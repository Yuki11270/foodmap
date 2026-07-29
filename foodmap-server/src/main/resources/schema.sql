CREATE TABLE IF NOT EXISTS app_state (
  id INT PRIMARY KEY,
  state CLOB NOT NULL,
  version BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS user_credentials (
  user_id VARCHAR(64) PRIMARY KEY,
  password_hash VARCHAR(100) NOT NULL,
  refresh_token_hash VARCHAR(128),
  refresh_expires_at TIMESTAMP
);
