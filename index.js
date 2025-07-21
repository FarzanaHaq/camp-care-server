const express = require("express");
const jwt = require("jsonwebtoken");
var cookieParser = require("cookie-parser");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
require("dotenv").config();
const app = express();
const port = 3000;
var cors = require("cors");
const stripe = require("stripe")(
  "sk_test_51Rl1cFRqsLeiCeWjyIGbKEPx6vnCUsqjx7gA0fNBa3t9G8cH7WNiOrVQlUzbbYzQ71DpoEpAjbjwbT6Unx8Ygvxn00oG04TOrG"
);

app.use(
  cors({
    origin: "http://localhost:5173",
  })
);
app.use(express.json());
app.use(cookieParser());

const uri =
  `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASSWORD}@cluster0.p0retcm.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    const db = client.db("campdb");
    const campCollection = db.collection("camps");
    const joinCollection = db.collection("join");
    const userCollection = db.collection("user");
    const feedbackCollection = db.collection("feedback");
    const paymentCollection = db.collection("payment");

    app.post("/add-camp", async (req, res) => {
      const camp = req.body;
      const result = await campCollection.insertOne(camp);
      res.send(result);
    });

    app.get("/camps", async (req, res) => {
      try {
        const result = await campCollection
          .find()
          .sort({ participantCount: -1 })
          .toArray();
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch camps", error });
      }
    });
    app.get("/camp-details/:campId", async (req, res) => {
      const id = req.params.campId;
      const query = { _id: new ObjectId(id) };
      const result = await campCollection.findOne(query);
      res.send(result);
    });

    app.post("/create-payment-new", async (req, res) => {
      const { price, Id } = req.body;
      const query = { _id: new ObjectId(Id) };
      const camp = await joinCollection.findOne(query);
      if (!camp) return res.status(404).send({ message: "Camp Not Found" });

      const { client_secret } = await stripe.paymentIntents.create({
        amount: Math.round(price * 100),
        currency: "usd",
        automatic_payment_methods: {
          enabled: true,
        },
      });
      res.send({ clientSecret: client_secret });
    });

    app.post("/order", async (req, res) => {
      const newData = req.body;
      const result = await joinCollection.insertOne(newData);
      res.send(result);
    });

    app.post("/user", async (req, res) => {
      const userData = req.body;
      userData.role = "participant";
      userData.created_at = new Date().toISOString();
      userData.last_loggedIn = new Date().toISOString();
      const query = {
        email: userData?.email,
      };
      const alreadyExists = await userCollection.findOne(query);
      if (!!alreadyExists) {
        const result = await userCollection.updateOne(query, {
          $set: { last_loggedIn: new Date().toISOString() },
        });
        return res.send(result);
      }
      const result = await userCollection.insertOne(userData);
      res.send(result);
    });

    app.patch("/update-user", async (req, res) => {
      const userData = req.body;
      userData.last_loggedIn = new Date().toISOString();
      const query = {
        email: userData?.email,
      };
      const alreadyExists = await userCollection.findOne(query);
      if (!!alreadyExists) {
        const result = await userCollection.updateOne(query, {
          $set: {
            last_loggedIn: new Date().toISOString(),
            name: userData.name,
            image: userData.image,
          },
        });
        return res.send(result);
      }
      res.send({ message: "user Not Found" });
    });

    app.get("/user/role/:email", async (req, res) => {
      const email = req.params.email;
      const result = await userCollection.findOne({ email });
      if (!result) return res.status(404).send({ message: "User Not Found." });
      res.send({ role: result?.role });
    });

    app.patch("/quantity-update/:id", async (req, res) => {
      const id = req.params.id;
      const result = await campCollection.updateOne(
        { _id: new ObjectId(id) },
        { $inc: { participantCount: 1 } }
      );

      res.send(result);
    });

    app.get("/all-register", async (req, res) => {
      const email = req.query.email;
      const query = { userEmail: email };
      const result = await joinCollection.find(query).toArray();
      res.send(result);
    });

    app.get("/pay-register", async (req, res) => {
      const id = req.query.id;
      const query = { _id: new ObjectId(id) };
      const result = await joinCollection.find(query).toArray();
      res.send(result);
    });

    app.patch("/pay-second/:id", async (req, res) => {
      const id = req.params.id; // ✅ use params
      const { transactionId, status, feedback } = req.body;

      const result = await joinCollection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            transactionId,
            status,
            feedback,
          },
        }
      );

      res.send(result);
    });

    app.delete("/delete-my-camps/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await joinCollection.deleteOne(query);
      res.send(result);
    });

    app.post("/feedback", async (req, res) => {
      const feedback = req.body;
      const result = await feedbackCollection.insertOne(feedback);
      res.send(result);
    });

    app.post("/payment", async (req, res) => {
      const payment = req.body;
      const result = await paymentCollection.insertOne(payment);
      res.send(result);
    });

    app.get("/all-payment", async (req, res) => {
      const email = req.query.email;
      const query = { userEmail: email };
      const result = await paymentCollection.find(query).toArray();
      res.send(result);
    });

    app.put("/update-camps/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const options = { upsert: true };
      const updatedCaps = req.body;
      const updatedDoc = {
        $set: updatedCaps,
      };

      const result = await campCollection.updateOne(
        query,
        updatedDoc,
        options
      );
      res.send(result);
    });

  app.delete("/delete-camp/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await campCollection.deleteOne(query);
      res.send(result);
    });

    app.get("/all-registered-camps", async (req, res) => {
      const result = await joinCollection
          .find()
          .toArray();
        res.send(result);
    });


    app.patch("/confirm/:id", async (req, res) => {
      const id = req.params.id; // ✅ use params
      const { conformatioon } = req.body;

      const result = await joinCollection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
           conformatioon
          },
        }
      );

      res.send(result);
    });

  app.delete("/delete-camp/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await joinCollection.deleteOne(query);
      res.send(result);
    });

  app.get("/all-feedback", async (req, res) => {
      const result = await feedbackCollection
          .find()
          .toArray();
        res.send(result);
    });




    await client.connect();

    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    //await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
