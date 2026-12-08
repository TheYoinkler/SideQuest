// Domain vocabulary for SideQuest: categories, verification methods, levels, badges.

export const CATEGORIES = {
  mind: { id: 'mind', label: 'Mind', blurb: 'Reading & learning', color: '#8B7CFF', icon: 'book-open' },
  body: { id: 'body', label: 'Body', blurb: 'Movement & sport', color: '#FF7A50', icon: 'footprints' },
  explore: { id: 'explore', label: 'Explore', blurb: 'Places & community', color: '#2FD5B0', icon: 'compass' },
};

export const VERIFY = {
  quiz: { id: 'quiz', label: 'Reading quiz', short: 'Quiz', icon: 'list-checks', how: 'Pass a short quiz in the app' },
  steps: { id: 'steps', label: 'Step goal', short: 'Steps', icon: 'footprints', how: "Counted by your phone's step sensor" },
  checkin: { id: 'checkin', label: 'QR check-in', short: 'Check-in', icon: 'scan-line', how: 'Scan the QR code at the venue' },
  photo: { id: 'photo', label: 'Photo proof', short: 'Photo', icon: 'camera', how: 'Upload a photo for the host to approve' },
};

export const HOST_TYPES = {
  municipality: { label: 'Municipality', icon: 'landmark' },
  school: { label: 'School', icon: 'graduation-cap' },
  library: { label: 'Library', icon: 'library' },
  club: { label: 'Sports club', icon: 'trophy' },
  gym: { label: 'Gym', icon: 'dumbbell' },
  business: { label: 'Local business', icon: 'store' },
};

// XP thresholds for levels 1..10; beyond level 10 every level costs 700 XP more.
const LEVELS = [0, 200, 450, 750, 1100, 1500, 1950, 2450, 3000, 3600];
const TITLES = ['Rookie', 'Scout', 'Explorer', 'Pathfinder', 'Trailblazer', 'Voyager', 'Ranger', 'Champion', 'Hero', 'Legend'];

function threshold(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  return LEVELS[LEVELS.length - 1] + 700 * (level - LEVELS.length);
}

export function levelInfo(xp) {
  xp = Math.max(0, Math.round(xp || 0));
  let level = 1;
  while (xp >= threshold(level + 1)) level++;
  const floor = threshold(level);
  const next = threshold(level + 1);
  return {
    level,
    title: TITLES[Math.min(level, TITLES.length) - 1],
    xp,
    floor,
    next,
    into: xp - floor,
    span: next - floor,
    progress: (xp - floor) / (next - floor),
  };
}

export const BADGES = [
  { id: 'first', label: 'First Quest', desc: 'Complete your first mission', icon: 'flag' },
  { id: 'bookworm', label: 'Bookworm', desc: 'Complete 3 Mind missions', icon: 'book-open' },
  { id: 'mover', label: 'Mover', desc: 'Complete 3 Body missions', icon: 'zap' },
  { id: 'explorer', label: 'Explorer', desc: 'Complete 3 Explore missions', icon: 'compass' },
  { id: 'allround', label: 'All-Rounder', desc: 'Finish one mission in every category', icon: 'shapes' },
  { id: 'team', label: 'Team Player', desc: 'Add steps to a team quest', icon: 'users' },
  { id: 'streak', label: 'On a Roll', desc: 'Complete missions 3 days in a row', icon: 'flame' },
];

export const AVATAR_COLORS = ['#C6F432', '#8B7CFF', '#FF7A50', '#2FD5B0', '#FFC94D', '#5BB8FF', '#FF6FA8', '#B48CFF'];
export const AVATAR_ICONS = ['rocket', 'star', 'zap', 'flame', 'leaf', 'headphones', 'gamepad-2', 'ghost', 'moon', 'sparkles', 'heart', 'crown'];

export const STEP_LENGTH_M = 0.77; // average stride used to turn team-quest steps into kilometres
