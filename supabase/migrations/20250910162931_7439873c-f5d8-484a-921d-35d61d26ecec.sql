-- Create enum for study card types
CREATE TYPE study_card_type AS ENUM ('flashcard', 'qa', 'cloze');

-- Create enum for difficulty levels
CREATE TYPE difficulty_level AS ENUM ('easy', 'medium', 'hard');

-- Create study_sets table
CREATE TABLE public.study_sets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  concept_tags TEXT[] DEFAULT '{}',
  source_note_ids UUID[] DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create study_cards table
CREATE TABLE public.study_cards (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  study_set_id UUID NOT NULL REFERENCES public.study_sets(id) ON DELETE CASCADE,
  card_type study_card_type NOT NULL DEFAULT 'flashcard',
  concept TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  explanation TEXT,
  difficulty difficulty_level NOT NULL DEFAULT 'medium',
  source_note_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create study_card_srs table for spaced repetition
CREATE TABLE public.study_card_srs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  study_card_id UUID NOT NULL REFERENCES public.study_cards(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  ease_factor DECIMAL(3,2) NOT NULL DEFAULT 2.50,
  interval_days INTEGER NOT NULL DEFAULT 1,
  repetitions INTEGER NOT NULL DEFAULT 0,
  next_review_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(study_card_id, user_id)
);

-- Create study_reviews table for tracking reviews
CREATE TABLE public.study_reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  study_card_id UUID NOT NULL REFERENCES public.study_cards(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  quality_rating INTEGER NOT NULL CHECK (quality_rating >= 0 AND quality_rating <= 5),
  response_time_ms INTEGER,
  reviewed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.study_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_card_srs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_reviews ENABLE ROW LEVEL SECURITY;

-- RLS Policies for study_sets
CREATE POLICY "Users can view their own study sets"
ON public.study_sets FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own study sets"
ON public.study_sets FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own study sets"
ON public.study_sets FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own study sets"
ON public.study_sets FOR DELETE
USING (auth.uid() = user_id);

-- RLS Policies for study_cards
CREATE POLICY "Users can view cards from their own study sets"
ON public.study_cards FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.study_sets ss
  WHERE ss.id = study_cards.study_set_id
  AND ss.user_id = auth.uid()
));

CREATE POLICY "Users can create cards in their own study sets"
ON public.study_cards FOR INSERT
WITH CHECK (EXISTS (
  SELECT 1 FROM public.study_sets ss
  WHERE ss.id = study_cards.study_set_id
  AND ss.user_id = auth.uid()
));

CREATE POLICY "Users can update cards in their own study sets"
ON public.study_cards FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM public.study_sets ss
  WHERE ss.id = study_cards.study_set_id
  AND ss.user_id = auth.uid()
));

CREATE POLICY "Users can delete cards from their own study sets"
ON public.study_cards FOR DELETE
USING (EXISTS (
  SELECT 1 FROM public.study_sets ss
  WHERE ss.id = study_cards.study_set_id
  AND ss.user_id = auth.uid()
));

-- RLS Policies for study_card_srs
CREATE POLICY "Users can view their own SRS data"
ON public.study_card_srs FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own SRS data"
ON public.study_card_srs FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own SRS data"
ON public.study_card_srs FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own SRS data"
ON public.study_card_srs FOR DELETE
USING (auth.uid() = user_id);

-- RLS Policies for study_reviews
CREATE POLICY "Users can view their own review history"
ON public.study_reviews FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own reviews"
ON public.study_reviews FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Create indexes for better performance
CREATE INDEX idx_study_sets_user_id ON public.study_sets(user_id);
CREATE INDEX idx_study_cards_study_set_id ON public.study_cards(study_set_id);
CREATE INDEX idx_study_card_srs_user_id_next_review ON public.study_card_srs(user_id, next_review_date);
CREATE INDEX idx_study_reviews_user_id_reviewed_at ON public.study_reviews(user_id, reviewed_at);

-- Create trigger for updating timestamps
CREATE TRIGGER update_study_sets_updated_at
  BEFORE UPDATE ON public.study_sets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER update_study_card_srs_updated_at
  BEFORE UPDATE ON public.study_card_srs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();