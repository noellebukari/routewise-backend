CREATE TABLE IF NOT EXISTS safety_guides (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title VARCHAR(120) NOT NULL CHECK (title ~ '[^[:space:]]'),
    category TEXT NOT NULL CHECK (category IN (
        'Boarding Safety', 'Personal Belongings', 'Fares and Change',
        'First-Time Riders', 'Commuter Etiquette'
    )),
    content TEXT NOT NULL CHECK (content ~ '[^[:space:]]'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (category, title)
);

CREATE OR REPLACE FUNCTION routewise_set_guide_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER safety_guides_updated_at
BEFORE UPDATE ON safety_guides
FOR EACH ROW EXECUTE FUNCTION routewise_set_guide_updated_at();
