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
const paymentsCollection = database.collection("payments");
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
    createdAt: new Date(),
  };
  const result = await menuCollection.insertOne(menuData);
  res.send(result);
});
// Browse Menu - Only Approved Items
app.get("/add-menus", async (req, res) => {
  const result = await menuCollection.find({ status: "Approved" }).toArray();

  res.send(result);
});

// Admin Manage Menu Items - All Items
app.get("/admin-menu-items", async (req, res) => {
  const result = await menuCollection.find().toArray();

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
// admin Manage-menu -items-update

app.get("/admin", async (req, res) => {
  const cursor = usersCollection.find();
  const result = await cursor.toArray();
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
    return res.send({
      success: false,
      message: "Session Id is required",
    });
  }

  const { status, customer_email, metadata, payment_intent, payment_status } =
    await stripe.checkout.sessions.retrieve(sessionId);

  if (status === "complete" && payment_status === "paid") {
    const existingPayment = await paymentsCollection.findOne({
      sessionId,
    });

    if (existingPayment) {
      return res.send({
        success: false,
        message: "Payment already verified",
      });
    }

    const payment = {
      status,
      customer_email,
      sessionId,
      userId: metadata.userId,
      payment_intent,
      payment_status,
    };

    const result = await paymentsCollection.insertOne(payment);

    const query = {
      _id: new ObjectId(metadata.userId),
    };

    const updateDoc = {
      $set: {
        premium: true,
      },
    };

    const updateResult = await usersCollection.updateOne(query, updateDoc);

    res.send({
      success: true,
      result,
      updateResult,
    });
  } else {
    res.send({
      success: false,
      message: "Payment verification failed",
    });
  }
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
connectToMongoDB();
app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
