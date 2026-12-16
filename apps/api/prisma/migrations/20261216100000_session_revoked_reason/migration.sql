-- Records why a session was closed by the system (e.g. DEVICE_LIMIT), so the client can say so.
ALTER TABLE "Session" ADD COLUMN "revokedReason" TEXT;
