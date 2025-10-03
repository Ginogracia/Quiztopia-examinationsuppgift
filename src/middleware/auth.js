const jwt = require("jsonwebtoken");

//Middleware för JWT authentication

const authMiddleware = () => ({
  before: async (request) => {
    const hdr = request.event.headers?.authorization || request.event.headers?.Authorization;
    if (!hdr || !hdr.startsWith("Bearer ")) {
      const err = new Error("Unauthorized");
      err.statusCode = 401;
      throw err;
    }
    try {
      const token = hdr.replace("Bearer ", "");
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      request.event.user = { userId: decoded.userId, username: decoded.username };
    } catch (_) {
      const err = new Error("Invalid token");
      err.statusCode = 401;
      throw err;
    }
  },
});

module.exports = authMiddleware;
