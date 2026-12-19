-- Тестовые данные только для локальной разработки (npm run dev).
-- Telegram ID вымышленный: бот не сможет ему написать, но в кабинете с ним можно работать.
INSERT INTO users(uid,name) VALUES(100000001,'Тестовый участник') ON CONFLICT(uid) DO NOTHING;
