-- Phase 1 correction: remove local Agent / Account Manager workspace.
--
-- MCOM Links is a business-only platform. Agents, Account Managers,
-- consultants and affiliates operate in 247GBS Affiliates and are linked
-- through Central Hub (backend-to-backend), never through local assignments.
--
-- Apply after `phase1-migration.sql` on environments that already ran it.

BEGIN;

DROP TABLE IF EXISTS "TaskSubmission";
DROP TABLE IF EXISTS "Task";
DROP TABLE IF EXISTS "BusinessAssignment";
DROP TABLE IF EXISTS "AgentCommLog";

ALTER TABLE "BusinessProfile" DROP COLUMN IF EXISTS "agentId";
ALTER TABLE "PromotionalItem" DROP COLUMN IF EXISTS "preparedByAgentId";

COMMIT;
