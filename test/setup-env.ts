// Sets required env vars before any module is imported in the e2e test suite.
// These are not real credentials — they exist only to satisfy the Joi schema.
process.env.DB_HOST = 'localhost';
process.env.DB_NAME = 'test_db';
process.env.DB_USER = 'test_user';
process.env.DB_PASSWORD = 'test_password';
