-- Align clean databases with the CmsContentTypeEnum value already present in
-- the connected database. This is additive and does not touch CmsContent rows.
ALTER TYPE "CmsContentTypeEnum" ADD VALUE IF NOT EXISTS 'CMS_FORM';
