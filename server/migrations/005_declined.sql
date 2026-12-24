-- submissions.status 3 = declined (the university says it will not enter this competition)
ALTER TABLE submissions ADD COLUMN declined_at INTEGER;
