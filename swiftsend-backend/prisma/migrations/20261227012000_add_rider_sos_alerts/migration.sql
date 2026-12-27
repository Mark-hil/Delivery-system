CREATE TABLE "RiderSosAlert" (
    "id" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "locationLabel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiderSosAlert_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RiderSosAlert_riderId_createdAt_idx"
ON "RiderSosAlert"("riderId", "createdAt");

CREATE INDEX "RiderSosAlert_createdAt_idx"
ON "RiderSosAlert"("createdAt");

ALTER TABLE "RiderSosAlert"
ADD CONSTRAINT "RiderSosAlert_riderId_fkey"
FOREIGN KEY ("riderId") REFERENCES "RiderProfile"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RiderSosAlert" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RiderSosAlert" FORCE ROW LEVEL SECURITY;

CREATE POLICY "rider_sos_alert_isolation_policy" ON "RiderSosAlert"
USING (
  current_setting('app.current_user_id', true) IS NULL
  OR current_setting('app.current_user_id', true) = ''
  OR current_setting('app.current_user_role', true) = 'admin'
  OR (
    current_setting('app.current_user_role', true) = 'rider'
    AND EXISTS (
      SELECT 1 FROM "RiderProfile" rp
      WHERE rp."id" = "RiderSosAlert"."riderId"
        AND rp."userId" = current_setting('app.current_user_id', true)
    )
  )
)
WITH CHECK (
  current_setting('app.current_user_id', true) IS NULL
  OR current_setting('app.current_user_id', true) = ''
  OR current_setting('app.current_user_role', true) = 'admin'
  OR (
    current_setting('app.current_user_role', true) = 'rider'
    AND EXISTS (
      SELECT 1 FROM "RiderProfile" rp
      WHERE rp."id" = "RiderSosAlert"."riderId"
        AND rp."userId" = current_setting('app.current_user_id', true)
    )
  )
);
