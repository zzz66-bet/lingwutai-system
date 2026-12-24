ALTER TABLE onboarding_invites ADD COLUMN test_expires_at INTEGER;
--> statement-breakpoint
UPDATE claim_qrs SET name='入职工具包' WHERE code='welcome-kit';
