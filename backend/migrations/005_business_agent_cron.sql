-- Run only opted-in shops; alerts stay inside the app, no outgoing messages.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('salessathi-agent-hourly','0 * * * *','SELECT salessathi.agent_run_enabled();');
