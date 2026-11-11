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
ALTER TABLE user_credentials ADD COLUMN IF NOT EXISTS username_key VARCHAR(128);
CREATE UNIQUE INDEX IF NOT EXISTS uq_credentials_username ON user_credentials(username_key);

CREATE TABLE IF NOT EXISTS auth_sessions (
  session_id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL REFERENCES user_credentials(user_id),
  refresh_token_hash VARCHAR(64) NOT NULL,
  refresh_expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  rotated_at TIMESTAMP,
  revoked_at TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_session_refresh ON auth_sessions(refresh_token_hash);
CREATE INDEX IF NOT EXISTS ix_session_user ON auth_sessions(user_id);
