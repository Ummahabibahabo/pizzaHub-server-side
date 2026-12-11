import "dotenv/config";
import express from "express";
import cors from "cors";
import { MongoClient, ObjectId } from "mongodb";
import Stripe from "stripe";
const stripe = new Stripe(process.env.NEXT_PUBLIC_STRIPE_SECRET_KEY);
const app = express();
const port = process.env.PORT || 5000;
// middleware

app.use(cors());
app.use(express.json());

const client = new MongoClient(process.env.MONGO_DB_URL);
const database = client.db("pizzaHub_db");
const usersCollection = database.collection("user");
const menuCollection = database.collection("menuItems");

const transactionsCollection = database.collection("transactions");
const orderCollection = database.collection("orders");
export async function connectToMongoDB() {
  try {
    await client.connect();

    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}

app.get("/", (req, res) => {
  res.send("Hello World!");
});
// user-get
app.get("/users", async (req, res) => {
  const cursor = usersCollection.find();
  const result = await cursor.toArray();
  res.send(result);
});
// user-details api
app.get("/user/:id", async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await usersCollection.findOne(query);
  res.send(result);
});

app.get("/users/:id/premium", async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await usersCollection.findOne(query, {
    projection: { premium: 1 },
  });
  res.send(result);
});
// vendor
// menu-post
app.post("/add-menu", async (req, res) => {
  const menu = req.body;
  const menuData = {
    ...menu,
    status: "Pending",
    isActive: true,
    createdAt: new Date(),
  };
  const result = await menuCollection.insertOne(menuData);
  res.send(result);
});
// vendor -items by email
app.get("/vendor-items/:email", async (req, res) => {
  const { email } = req.params;
  const result = await menuCollection.find({ vendorEmail: email }).toArray();
  res.send(result);
});
// Helper to build query for approved and active menu items
async function getApprovedActiveQuery() {
  const blockedVendors = await usersCollection
    .find({ isBlocked: true })
    .toArray();
  const blockedEmails = blockedVendors.map((user) => user.email);

  return {
    status: "Approved",
    isActive: { $ne: false },
    vendorEmail: { $nin: blockedEmails },
  };
}

// Browse Menu - Only Approved and Active Items
app.get("/add-menus", async (req, res) => {
  const { category } = req.query;
  const query = await getApprovedActiveQuery();

  if (category && category !== "All") {
    query.category = category;
  }

  const result = await menuCollection.find(query).toArray();

  res.send(result);
});

// Home Page - Featured Menu Items (Approved & Active, minimum 6 items)
app.get("/featured-menus", async (req, res) => {
  const query = await getApprovedActiveQuery();

  const result = await menuCollection
    .find(query)
    .sort({ createdAt: -1 })
    .limit(6)
    .toArray();

  res.send(result);
});

// Home Page - Pizza Categories with item counts
app.get("/menu-categories", async (req, res) => {
  const query = await getApprovedActiveQuery();
  const approvedMenus = await menuCollection.find(query).toArray();

  const categories = [
    "Classic Pizzas",
    "Vegetarian Pizzas",
    "Meat Lovers",
    "Specialty / Gourmet Pizzas",
    "Sides & Appetizers",
    "Beverages & Desserts",
  ];

  const result = categories.map((categoryName) => {
    const count = approvedMenus.filter(
      (item) => item.category === categoryName,
    ).length;

    return {
      name: categoryName,
      count,
    };
  });

  res.send(result);
});

// Admin Manage Menu Items - All Items
app.get("/admin-menu-items", async (req, res) => {
  const result = await menuCollection.find().toArray();

  res.send(result);
});
// admin overview api
app.get("/admin/user-stats", async (req, res) => {
  const totalUsers = await usersCollection.countDocuments();

  const totalVendors = await usersCollection.countDocuments({
    role: "vendor",
  });

  const totalCustomers = await usersCollection.countDocuments({
    role: "customer",
  });

  res.send({
    success: true,
    totalUsers,
    totalVendors,
    totalCustomers,
  });
});
// admin Manage-menu -items-update

app.get("/admin", async (req, res) => {
  const cursor = usersCollection.find();
  const result = await cursor.toArray();
  res.send(result);
});
// admin in page users block api

app.patch("/admin-user-block/:id", async (req, res) => {
  const { id } = req.params;
  const { isBlocked } = req.body;
  const query = { _id: new ObjectId(id) };
  const updateDoc = {
    $set: {
      isBlocked: isBlocked,
    },
  };
  const result = await usersCollection.updateOne(query, updateDoc);
  res.send(result);
});
// add-menu-count
app.get("/add-menus/count/:email", async (req, res) => {
  const { email } = req.params;
  const result = await menuCollection.countDocuments({
    vendorEmail: email,
  });
  res.send({ count: result });
});
// orders from customer
app.get("/vendor-orders/:email", async (req, res) => {
  const { email } = req.params;
  const result = await orderCollection.find({ vendorEmail: email }).toArray();
  res.send(result);
});
// orders from customer
app.get("/vendor-orders-menu-items", async (req, res) => {
  const result = await orderCollection.find().toArray();
  res.send(result);
});
// order status update
app.patch("/vendor-status-update/:id", async (req, res) => {
  const { id } = req.params;
  const query = { _id: new ObjectId(id) };

  const updateDoc = {
    $set: {
      orderStatus: req.body.orderStatus,
    },
  };
  const result = await orderCollection.updateOne(query, updateDoc);
  res.send(result);
});

// Delete inappropriate items by admin
app.delete("/delete-inappropriate-item/:id", async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await menuCollection.deleteOne(query);
  res.send(result);
});
// order status update
app.patch("/admin-status-update/:id", async (req, res) => {
  const { id } = req.params;
  const query = { _id: new ObjectId(id) };

  const updateDoc = {
    $set: {
      status: req.body.status,
    },
  };
  const result = await menuCollection.updateOne(query, updateDoc);
  res.send(result);
});
// get menu by id
app.get("/menu/:id", async (req, res) => {
  const { id } = req.params;
  const query = { _id: new ObjectId(id) };
  const result = await menuCollection.findOne(query);
  res.send(result);
});
// add-menu-item by email
app.get("/my-menu-by-email/:email", async (req, res) => {
  const { email } = req.params;
  const result = await menuCollection.find({ vendorEmail: email }).toArray();
  res.send(result);
});

// update-my-menu
app.patch("/update-my-menu/:id", async (req, res) => {
  const { id } = req.params;
  const { _id, ...data } = req.body;
  const query = { _id: new ObjectId(id) };
  console.log("Backend form query", query);
  const result = await menuCollection.updateOne(query, {
    $set: data,
  });

  res.send(result);
});

// Delete-by-my-menuPage
app.delete("/delete-my-menu/:id", async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await menuCollection.deleteOne(query);
  res.send(result);
});

// post payment api

app.post("/payments/checkout-verify", async (req, res) => {
  const { sessionId } = req.body;

  if (!sessionId) {
    return res.status(400).send({
      success: false,
      message: "Session Id is required",
    });
  }

  const stripeSession = await stripe.checkout.sessions.retrieve(sessionId);

  const {
    id,
    status,
    metadata,
    payment_intent,
    payment_status,
    amount_total,
    currency,
    customer_email,
    customer_details,
    subscription,
  } = stripeSession;

  if (status !== "complete" || payment_status !== "paid") {
    return res.status(400).send({
      success: false,
      message: "Payment verification failed",
    });
  }

  const userId = metadata?.userId;

  const vendorName = metadata?.vendorName || "Unknown Vendor";

  const vendorEmail =
    metadata?.vendorEmail || customer_email || customer_details?.email;

  const plan = metadata?.plan || "Premium";

  if (!userId || !vendorEmail) {
    return res.status(400).send({
      success: false,
      message: "Vendor information not found",
    });
  }

  if (!ObjectId.isValid(userId)) {
    return res.status(400).send({
      success: false,
      message: "Invalid User ID",
    });
  }

  const existingPayment = await transactionsCollection.findOne({
    sessionId: id,
  });

  const query = {
    _id: new ObjectId(userId),
  };

  const updateDoc = {
    $set: {
      premium: true,
    },
  };

  const updateResult = await usersCollection.updateOne(query, updateDoc);

  if (existingPayment) {
    return res.send({
      success: true,
      message: "Payment already verified",
      payment: existingPayment,
      updateResult,
    });
  }

  const payment = {
    userId,
    vendorName,
    vendorEmail,
    plan,
    amount: amount_total,
    currency,
    sessionId: id,
    payment_intent,
    subscription,
    payment_status,
    status: "Successful",
    createdAt: new Date(),
  };

  const result = await transactionsCollection.insertOne(payment);

  return res.send({
    success: true,
    message: "Payment verified successfully",
    result,
    updateResult,
  });
});

// GET All Transactions
app.get("/transactions/all-transactions", async (req, res) => {
  const result = await transactionsCollection
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  res.send({
    success: true,
    data: result,
  });
});
// customer
// order-post
app.post("/menu-order", async (req, res) => {
  const order = req.body;
  const result = await orderCollection.insertOne(order);
  res.send(result);
});
// get order menu

app.get("/orders-menu", async (req, res) => {
  const cursor = orderCollection.find();
  const result = await cursor.toArray();
  res.send(result);
});
// get order by email
app.get("/my-order-by-email/:email", async (req, res) => {
  const { email } = req.params;
  const result = await orderCollection.find({ customerEmail: email }).toArray();
  res.send(result);
});
// Delete-by-my-OrderPage
app.delete("/delete-my-order/:id", async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await orderCollection.deleteOne(query);
  res.send(result);
});
// add-review

app.post("/add-review", async (req, res) => {
  const { orderId, itemId, rating, comment } = req.body;

  // Find order
  const query = { _id: new ObjectId(orderId) };

  const order = await orderCollection.findOne(query);

  // Create review
  const reviewData = {
    orderId: orderId,
    customerId: order.customerId,
    customerName: order.customerName,
    rating: rating,
    comment: comment,
    createdAt: new Date().toISOString(),
  };

  // Save review
  const result = await menuCollection.updateOne(
    { _id: new ObjectId(itemId) },
    { $push: { reviews: reviewData } }
  );

  res.send(result);
});


connectToMongoDB();
app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
