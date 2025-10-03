const db = require("../utils/db");
const middy = require("@middy/core");
const httpJsonBodyParser = require("@middy/http-json-body-parser");
const httpErrorHandler = require("@middy/http-error-handler");
const auth = require("../middleware/auth");
const { ok, err } = require("../utils/response");
const crypto = require("crypto");

const QUIZZES_TABLE = process.env.QUIZZES_TABLE;
const QUESTIONS_TABLE = process.env.QUESTIONS_TABLE;

const _addQuestion = async (event) => {
  try {
    const quizId = event.pathParameters?.id;
    const { question, answer, lon, lat } = event.body || {};
    if (!quizId) return err(400, "quiz id required");
    if (!question || !answer) return err(400, "question and answer required");

    const quiz = await db.get({ TableName: QUIZZES_TABLE, Key: { quizId } }).promise();
    if (!quiz.Item) return err(404, "quiz not found");
    if (quiz.Item.userId !== event.user.userId) return err(403, "forbidden");

    const questionId = crypto.randomUUID();
    await db.put({
      TableName: QUESTIONS_TABLE,
      Item: {
        quizId, questionId, question, answer,
        lon: typeof lon === "number" ? lon : null,
        lat: typeof lat === "number" ? lat : null,
        createdAt: new Date().toISOString(),
      },
    }).promise();

    return ok({ questionId });
  } catch (e) {
    console.error(e);
    return err(500, "internal error");
  }
};

module.exports.addQuestion = middy(_addQuestion)
  .use(httpJsonBodyParser())
  .use(auth())
  .use(httpErrorHandler());
