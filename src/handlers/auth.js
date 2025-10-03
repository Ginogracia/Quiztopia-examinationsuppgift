const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../utils/db");
const { ok, created, err } = require("../utils/response");
const crypto = require("crypto");


//Signup och Login authentication

const USERS_TABLE = process.env.USERS_TABLE;

const getUserByUsername = async (username) => {
  const params = {
    TableName: USERS_TABLE,
    IndexName: "username-index",
    KeyConditionExpression: "username = :u",
    ExpressionAttributeValues: { ":u": username },
    Limit: 1,
  };
  const r = await db.query(params).promise();
  return r.Items?.[0] || null;
};

module.exports.signup = async (event) => {
  try {
    const body = JSON.parse(event.body || "{}");
    const { username, password } = body;
    if (!username || !password) return err(400, "username and password required");

    const exists = await getUserByUsername(username);
    if (exists) return err(409, "username already exists");

    const passwordHash = await bcrypt.hash(password, 10);
    const userId = crypto.randomUUID();

    await db.put({
      TableName: USERS_TABLE,
      Item: { userId, username, passwordHash, createdAt: new Date().toISOString() },
    }).promise();

    return created({ userId, username });
  } catch (e) {
    console.error(e);
    return err(500, "internal error");
  }
};

module.exports.login = async (event) => {
  try {
    const body = JSON.parse(event.body || "{}");
    const { username, password } = body;
    if (!username || !password) return err(400, "username and password required");

    const user = await getUserByUsername(username);
    if (!user) return err(401, "invalid credentials");

    const okPwd = await bcrypt.compare(password, user.passwordHash);
    if (!okPwd) return err(401, "invalid credentials");

    const token = jwt.sign(
      { userId: user.userId, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: "12h" }
    );
    return ok({ token });
  } catch (e) {
    console.error(e);
    return err(500, "internal error");
  }
};
