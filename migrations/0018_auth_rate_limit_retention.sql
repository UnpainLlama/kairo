-- Keep rate-limit storage bounded without a scheduled cleanup job.
-- All current auth and provider buckets have windows of 24 hours or less;
-- retain seven days to allow operational inspection after a bucket expires.
DELETE FROM auth_rate_limits
WHERE window_started_at < (CAST(strftime('%s', 'now') AS INTEGER) - 604800) * 1000;

CREATE TRIGGER IF NOT EXISTS auth_rate_limits_cleanup_after_insert
AFTER INSERT ON auth_rate_limits
BEGIN
  DELETE FROM auth_rate_limits
  WHERE window_started_at < (CAST(strftime('%s', 'now') AS INTEGER) - 604800) * 1000;
END;

CREATE TRIGGER IF NOT EXISTS auth_rate_limits_cleanup_after_update
AFTER UPDATE ON auth_rate_limits
BEGIN
  DELETE FROM auth_rate_limits
  WHERE window_started_at < (CAST(strftime('%s', 'now') AS INTEGER) - 604800) * 1000;
END;
