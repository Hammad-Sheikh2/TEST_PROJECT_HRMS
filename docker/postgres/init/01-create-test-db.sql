-- Creates the test database used by the e2e suite.
-- Runs once, when the PostgreSQL data volume is first created (see docker-compose.yml).
CREATE DATABASE hrms_test OWNER hrms_app;
