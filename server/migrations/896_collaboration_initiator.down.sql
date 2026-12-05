-- Removing this identity would restore historical authors' acceptance powers.
DO $$ BEGIN
    RAISE EXCEPTION 'collaboration_initiator_downgrade_unsupported: retain initiator authority and disable new conversions instead';
END $$;
