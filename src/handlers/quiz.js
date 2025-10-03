const db = require("../utils/db");
const middy = require("@middy/core");
const httpJsonBodyParser = require("@middy/http-json-body-parser");
const httpErrorHandler = require("@middy/http-error-handler");
const auth = require("../middleware/auth");
const { ok, created, err } = require("../utils/response");
const crypto = require("crypto");

const QUIZZES_TABLE = process.env.QUIZZES_TABLE;
const QUESTIONS_TABLE = process.env.QUESTIONS_TABLE;

const getAllQuizzes = async () => {
  const r = await db.scan({ TableName: QUIZZES_TABLE, ProjectionExpression: "quizId, title, userId" }).promise();
  return r.Items || [];
};
const getQuizById = async (quizId) => {
  const quiz = await db.get({ TableName: QUIZZES_TABLE, Key: { quizId } }).promise();
  if (!quiz.Item) return null;
  const questions = await db.query({
    TableName: QUESTIONS_TABLE,
    KeyConditionExpression: "quizId = :q",
    ExpressionAttributeValues: { ":q": quizId },
  }).promise();
  return { ...quiz.Item, questions: questions.Items || [] };
};

const _getQuiz = async (event) => {
  try {
    const id = event.queryStringParameters?.id;
    if (id) {
      const data = await getQuizById(id);
      if (!data) return err(404, "quiz not found");
      return ok({
        quizId: data.quizId,
        title: data.title,
        createdBy: data.userId,
        questions: data.questions.map(q => ({
          questionId: q.questionId,
          question: q.question,
          answer: q.answer,
          lon: q.lon,
          lat: q.lat,
        })),
      });
    }
    const list = await getAllQuizzes();
    return ok(list.map(q => ({ quizId: q.quizId, title: q.title, createdBy: q.userId })));
  } catch (e) {
    console.error(e);
    return err(500, "internal error");
  }
};
module.exports.getQuiz = _getQuiz; // no auth, public

const _createQuiz = async (event) => {
  try {
    const { title } = event.body || {};
    if (!title) return err(400, "title required");

    const quizId = crypto.randomUUID();
    await db.put({
      TableName: QUIZZES_TABLE,
      Item: { quizId, title, userId: event.user.userId, createdAt: new Date().toISOString() },
      ConditionExpression: "attribute_not_exists(quizId)",
    }).promise();

    return created({ quizId, title });
  } catch (e) {
    if (e.code === "ConditionalCheckFailedException") return err(409, "quiz already exists");
    console.error(e);
    return err(500, "internal error");
  }
};
module.exports.createQuiz = middy(_createQuiz)
  .use(httpJsonBodyParser())
  .use(auth())
  .use(httpErrorHandler());

const _deleteQuiz = async (event) => {
  try {
    const quizId = event.pathParameters?.id;
    if (!quizId) return err(400, "id required");

    const quiz = await db.get({ TableName: QUIZZES_TABLE, Key: { quizId } }).promise();
    if (!quiz.Item) return err(404, "not found");
    if (quiz.Item.userId !== event.user.userId) return err(403, "forbidden");

    // delete questions first
    const qs = await db.query({
      TableName: QUESTIONS_TABLE,
      KeyConditionExpression: "quizId = :q",
      ExpressionAttributeValues: { ":q": quizId },
    }).promise();
    if (qs.Items?.length) {
      const chunks = [];
      for (let i = 0; i < qs.Items.length; i += 25) chunks.push(qs.Items.slice(i, i + 25));
      for (const batch of chunks) {
        await db.batchWrite({
          RequestItems: {
            [QUESTIONS_TABLE]: batch.map(it => ({ DeleteRequest: { Key: { quizId, questionId: it.questionId } } })),
          },
        }).promise();
      }
    }

    // delete quiz
    await db.delete({ TableName: QUIZZES_TABLE, Key: { quizId } }).promise();
    return ok({ deleted: quizId });
  } catch (e) {
    console.error(e);
    return err(500, "internal error");
  }
};
module.exports.deleteQuiz = middy(_deleteQuiz)
  .use(auth())
  .use(httpErrorHandler());
