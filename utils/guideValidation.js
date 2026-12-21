const categories = [
  'Boarding Safety', 'Personal Belongings', 'Fares and Change',
  'First-Time Riders', 'Commuter Etiquette'
];

function findCategory(value) {
  if (typeof value === 'string') {
    return categories.find(name => name.toLowerCase() === value.trim().toLowerCase());
  }
}

function validateGuide(guide) {
  for (const field of ['title', 'category', 'content']) {
    const value = guide[field];
    if (typeof value !== 'string' || !value.trim() || value.includes('\0')) {
      return `Enter a non-empty ${field}.`;
    }
  }
  if ([...guide.title.trim()].length > 120) return 'Title cannot exceed 120 characters.';
  if (!findCategory(guide.category)) return 'Choose a valid safety guide category.';
}

module.exports = { categories, findCategory, validateGuide };
