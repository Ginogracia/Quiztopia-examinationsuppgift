const db = require("../utils/db");
const middy = require("@middy/core");
const httpJsonBodyParser = require("@middy/http-json-body-parser");
const httpErrorHandler = require("@middy/http-error-handler");
const auth = require("../middleware/auth");
const { ok, err } = require("../utils/response");

const LEADERBOARD_TABLE = process.env.LEADERBOARD_TABLE;
const SCORE_INDEX = process.env.LEADERBOARD_SCORE_INDEX;

// POST /quiz/{id}/score  { score: number }
const _registerScore = async (event) => {
  try {
    const quizId = event.pathParameters?.id;
    const { score } = event.body || {};
    if (!quizId) return err(400, "quiz id required");
    if (typeof score !== "number") return err(400, "score (number) required");

    // Upsert best score only
    const userId = event.user.userId;
    const existing = await db.get({
      TableName: LEADERBOARD_TABLE,
      Key: { quizId, userId },
    }).promise();

    const best = Math.max(existing.Item?.score || 0, score);
    await db.put({
      TableName: LEADERBOARD_TABLE,
      Item: {
        quizId, userId,
        score: best,
        updatedAt: new Date().toISOString(),
      },
    }).promise();

    return ok({ userId, quizId, score: best });
  } catch (e) {
    console.error(e);
    return err(500, "internal error");
  }
};

// GET /quiz/{id}/leaderboard?limit=10
const _getLeaderboard = async (event) => {
  try {
    const quizId = event.pathParameters?.id;
    const limit = Math.min(parseInt(event.queryStringParameters?.limit || "10", 10), 50);
    if (!quizId) return err(400, "quiz id required");

    const r = await db.query({
      TableName: LEADERBOARD_TABLE,
      IndexName: SCORE_INDEX,       // sort by score
      KeyConditionExpression: "quizId = :q",
      ExpressionAttributeValues: { ":q": quizId },
      ScanIndexForward: false,      // DESC
      Limit: limit,
    }).promise();

    return ok(r.Items || []);
  } catch (e) {
    console.error(e);
    return err(500, "internal error");
  }
};

module.exports.registerScore = middy(_registerScore)
  .use(httpJsonBodyParser())
  .use(auth())
  .use(httpErrorHandler());

module.exports.getLeaderboard = _getLeaderboard; // public
