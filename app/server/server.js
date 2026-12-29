require("dotenv").config();
const app = require("./src/app");
const PORT = process.env.PORT;
const connectDB = require("./src/database/db");

const startServer = async () => {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`Server is running at port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};
startServer();
