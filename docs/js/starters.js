// Original starter workouts for a home with dumbbells and a bench, and some for a kettlebell.
import { parseWorkoutText } from './model.js';
const TEXT = `
Full body A

Goblet squat 3x8-10, rest 90s
Dumbbell bench press 3x8-10, rest 90s
Dumbbell row 3x10 each side, rest 75s
Superset, 3 rounds, rest 60s
- Lateral raise 12 reps
- Dumbbell curl 10 reps

Plank 3x40s, rest 45s

Full body B

Romanian deadlift 3x8-10, rest 90s
Overhead press 3x8-10, rest 90s
Bulgarian split squat 3x8 each side, rest 90s
Superset, 3 rounds, rest 60s
- Chest-supported row 10 reps
- Push-up 12 reps

Dead bug 3x10, rest 45s

Push

Dumbbell bench press 4x6-8, rest 120s
Seated dumbbell press 3x8-10, rest 90s
Incline dumbbell press 3x10, rest 90s
Superset, 3 rounds, rest 60s
- Lateral raise 12 reps
- Overhead triceps extension 12 reps

Pull

Bent-over row 4x8, rest 120s
Dumbbell row 3x10 each side, rest 75s
Dumbbell pullover 3x10, rest 75s
Superset, 3 rounds, rest 60s
- Rear delt fly 12 reps
- Hammer curl 10 reps

Legs

Goblet squat 4x10, rest 90s
Romanian deadlift 4x8, rest 90s
Reverse lunge 3x10 each side, rest 75s
Hip thrust 3x12, rest 75s
Calf raise 3x15, rest 45s

Upper body quick hit

Superset, 4 rounds, rest 75s
- Dumbbell bench press 8 reps
- Bent-over row 8 reps

Superset, 3 rounds, rest 60s
- Overhead press 8 reps
- Dumbbell curl 10 reps

Kettlebell basics

Kettlebell deadlift 3x10, rest 60s
Kettlebell swing 5x15, rest 60s
Kettlebell clean and press 3x6 each side, rest 75s
Kettlebell row 3x10 each side, rest 60s
Kettlebell halo 2x10, rest 30s

Kettlebell sweat

Circuit, 5 rounds, rest 60s
- Kettlebell swing 40s
- Goblet squat 30s
- Push-up 30s
- Mountain climber 30s

No-equipment 20

Circuit, 4 rounds, rest 60s
- Bodyweight squat 40s
- Push-up 30s
- Reverse lunge 40s
- Plank 30s
- High knees 30s
`;
const NOTE = {
  'Full body A': 'Alternate with Full body B, two to four days a week.',
  'Full body B': 'Alternate with Full body A, two to four days a week.',
  Push: 'Chest, shoulders and triceps. Pairs with Pull and Legs.',
  Pull: 'Back and biceps. Pairs with Push and Legs.',
  Legs: 'Quads, hamstrings, glutes and calves.',
  'Upper body quick hit': 'Two supersets, no wasted time.',
  'Kettlebell basics': 'Learn the main lifts with one kettlebell.',
  'Kettlebell sweat': 'Timed rounds. Keep moving.',
  'No-equipment 20': 'Works anywhere, no weights.',
};
export const STARTERS = parseWorkoutText(TEXT).map(w => ({ ...w, id: `starter-${w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, note: NOTE[w.name] }));
