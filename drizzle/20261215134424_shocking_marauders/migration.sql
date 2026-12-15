ALTER TABLE "lecture_progress" DROP CONSTRAINT "lecture_progress_positions_valid", ADD CONSTRAINT "lecture_progress_positions_valid" CHECK (
          "duration" > 0
          AND "last_watched_position" >= 0
          AND "last_watched_position" <= "duration"
        );