CREATE INDEX CONCURRENTLY collaboration_conversion_recovery ON collaboration_conversion_operation(lease_until) WHERE result IS NULL AND kind = 'preparation_advance';
