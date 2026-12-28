// Exercise library. One exercise per block:
// Name | aliases (comma) | equipment | load | kind | muscles
// cue one / cue two
// step; step; step
//
// equipment: db (dumbbells), kb (kettlebell), bench, bw (nothing); joined with +
// load: pair (weight is per dumbbell, two used), one (single implement), bw (no weight asked)
// kind: reps or time; add " side" when done on each side
const RAW = `
Dumbbell bench press | bench press, bench, db bench, flat bench, chest press | db+bench | pair | reps | Chest, Triceps
Shoulder blades pinched, feet planted. / Lower slowly, then press up and slightly in.
Lie on the bench with a dumbbell in each hand at chest height; Press up until your arms are straight; Lower under control until your elbows are just below the bench
Incline dumbbell press | incline bench, incline press, incline db press, incline bench press | db+bench | pair | reps | Chest, Shoulders
Keep your ribs down and your chest tall. / Press up over your upper chest.
Set the bench to about 30 degrees; Start with the dumbbells beside your upper chest; Press up until your arms are straight, then lower slowly
Dumbbell floor press | floor press | db | pair | reps | Chest, Triceps
Pause when your elbows touch the floor. / Squeeze your chest at the top.
Lie on the floor with your knees bent; Press the dumbbells above your chest; Lower until your upper arms touch the floor, pause, and press again
Dumbbell fly | chest fly, db fly, flys, flyes | db+bench | pair | reps | Chest
Soft bend in the elbows the whole time. / Open wide, then hug a big tree.
Lie on the bench with the dumbbells above your chest; Open your arms wide with a slight elbow bend; Bring them back together over your chest
Dumbbell pullover | pullover, db pullover | db+bench | one | reps | Back, Chest
Reach back until you feel your lats stretch. / Ribs down, don't arch.
Lie on the bench holding one dumbbell above your chest; Lower it behind your head with nearly straight arms; Pull it back over your chest
Push-up | pushup, pushups, press up, press-up | bw | bw | reps | Chest, Triceps
Body in one straight line, abs tight. / Chest to the floor, elbows at forty five degrees.
Set your hands slightly wider than your shoulders; Lower your chest to just above the floor; Push the floor away until your arms are straight
Incline push-up | incline pushup, bench push-up | bench | bw | reps | Chest, Triceps
Hands on the bench, body in a straight line. / Lower your chest to the edge.
Put your hands on the edge of the bench and step your feet back; Lower your chest to the bench; Push back up without letting your hips sag
Decline push-up | decline pushup, feet elevated push-up | bench | bw | reps | Chest, Shoulders
Feet on the bench, hips level. / Control the way down.
Put your feet on the bench and hands on the floor; Lower your chest towards the floor; Push back up, keeping your body straight
Close-grip push-up | diamond push-up, diamond pushup, close grip pushup | bw | bw | reps | Triceps, Chest
Hands under your chest, elbows tucked. / Squeeze your triceps at the top.
Set your hands close together under your chest; Lower with your elbows brushing your sides; Push up until your arms are straight
Overhead press | shoulder press, dumbbell shoulder press, standing press, military press, ohp, db press | db | pair | reps | Shoulders, Triceps
Squeeze your glutes and brace your abs. / Press up until your biceps are by your ears.
Stand with the dumbbells at shoulder height; Press straight up without leaning back; Lower to your shoulders under control
Seated dumbbell press | seated shoulder press, seated press, seated overhead press | db+bench | pair | reps | Shoulders, Triceps
Sit tall with your back against the bench. / Don't let your lower back arch.
Sit on the upright bench with the dumbbells at your shoulders; Press up until your arms are straight; Lower to ear height and repeat
Arnold press | arnold | db+bench | pair | reps | Shoulders
Start with your palms facing you. / Rotate as you press.
Hold the dumbbells in front of your shoulders, palms in; Rotate your palms forward as you press up; Reverse the motion on the way down
Lateral raise | side raise, lateral raises, lat raise, side lateral raise | db | pair | reps | Shoulders
Lead with your elbows, not your hands. / Stop at shoulder height, then lower slowly.
Stand with the dumbbells at your sides; Raise them out to shoulder height with soft elbows; Lower slowly without swinging
Front raise | front raises | db | pair | reps | Shoulders
No swinging, keep your body still. / Raise to eye level and lower slowly.
Stand with the dumbbells in front of your thighs; Raise them to eye level with straight arms; Lower under control
Rear delt fly | reverse fly, rear delt raise, bent over fly | db | pair | reps | Shoulders, Back
Hinge over with a flat back. / Think about pulling your hands apart.
Hinge forward until your chest faces the floor; Raise the dumbbells out to the sides; Lower slowly
Upright row | db upright row | db | pair | reps | Shoulders, Back
Pull your elbows high and wide. / Keep the weights close to your body.
Hold the dumbbells in front of your thighs; Pull up along your body to chest height; Lower slowly
Dumbbell row | one arm row, single arm row, one-arm dumbbell row, db row, bent over dumbbell row | db+bench | one | reps side | Back, Biceps
Flat back, pull towards your hip. / Pause at the top, then stretch at the bottom.
Put one hand and knee on the bench; Pull the dumbbell to your hip; Lower until your arm is straight
Bent-over row | row, rows, bent over row, barbell row, two arm row, bent over rows | db | pair | reps | Back, Biceps
Hinge at your hips, back flat. / Squeeze your shoulder blades together.
Hinge forward with the dumbbells hanging; Row them to your lower ribs; Lower without rounding your back
Chest-supported row | incline row, chest supported dumbbell row, seal row | db+bench | pair | reps | Back
Chest stays glued to the bench. / Drive your elbows back.
Lie face down on an incline bench; Row both dumbbells to your ribs; Lower until your arms are straight
Renegade row | plank row | db | pair | reps | Back, Core
Feet wide, hips square to the floor. / Row without twisting.
Start in a push-up position with your hands on the dumbbells; Row one dumbbell to your hip; Set it down and switch sides, counting both as one rep
Dumbbell shrug | shrug, shrugs | db | pair | reps | Back
Straight up towards your ears. / Hold the top for a second.
Stand with the dumbbells at your sides; Lift your shoulders straight up; Lower slowly
Dumbbell curl | bicep curl, biceps curl, curl, curls, bicep curls, db curl | db | pair | reps | Biceps
Elbows pinned to your sides. / Lower all the way down.
Stand with your palms facing forward; Curl the dumbbells to your shoulders; Lower until your arms are straight
Hammer curl | hammer curls | db | pair | reps | Biceps, Forearms
Thumbs up, elbows still. / Slow on the way down.
Hold the dumbbells with your palms facing in; Curl to your shoulders; Lower under control
Incline curl | incline dumbbell curl | db+bench | pair | reps | Biceps
Let your arms hang back behind you. / Curl without moving your upper arms.
Lie back on an incline bench with your arms hanging; Curl the dumbbells up; Lower for a full stretch
Concentration curl | concentration curls | db+bench | one | reps side | Biceps
Elbow against your inner thigh. / Squeeze hard at the top.
Sit with your elbow braced on your inner thigh; Curl the dumbbell to your shoulder; Lower slowly
Overhead triceps extension | tricep extension, triceps extension, overhead extension, overhead tricep extension | db | one | reps | Triceps
Elbows point forward, close to your head. / Get a deep stretch at the bottom.
Hold one dumbbell overhead with both hands; Bend your elbows to lower it behind your head; Straighten your arms
Skull crusher | skullcrusher, skull crushers, lying triceps extension, lying tricep extension | db+bench | pair | reps | Triceps
Only your forearms move. / Lower beside your ears.
Lie on the bench with the dumbbells above your shoulders; Bend your elbows to lower them beside your head; Straighten your arms
Triceps kickback | tricep kickback, kickbacks, tricep kickbacks | db | pair | reps | Triceps
Upper arms parallel to the floor. / Straighten fully and squeeze.
Hinge forward with your elbows at your sides; Straighten your arms behind you; Bend back slowly
Bench dip | dips, tricep dips, triceps dip, bench dips | bench | bw | reps | Triceps, Chest
Keep your back close to the bench. / Elbows point straight back.
Hold the edge of the bench with your legs out; Lower until your elbows are at ninety degrees; Push back up
Goblet squat | goblet squats, db goblet squat, kettlebell goblet squat | db | one | reps | Quads, Glutes
Chest up, elbows inside your knees. / Sit down between your hips.
Hold one weight against your chest; Squat until your thighs are parallel or lower; Drive up through your whole foot
Dumbbell squat | squat, squats, db squat, back squat, front squat | db | pair | reps | Quads, Glutes
Brace before you go down. / Knees follow your toes.
Hold the dumbbells at your sides or shoulders; Squat until your thighs are parallel; Stand tall
Bodyweight squat | air squat, air squats, bodyweight squats | bw | bw | reps | Quads, Glutes
Weight on your whole foot. / Chest tall, hips back.
Stand with your feet shoulder width apart; Sit back and down; Stand and squeeze your glutes
Bulgarian split squat | bulgarian squat, split squat, rear foot elevated split squat, bulgarians | db+bench | pair | reps side | Quads, Glutes
Front foot flat, drop straight down. / Drive up through your front heel.
Rest your back foot on the bench; Lower until your front thigh is parallel; Push up through your front foot
Reverse lunge | lunge, lunges, reverse lunges, dumbbell lunge | db | pair | reps side | Quads, Glutes
Step back softly, knee just above the floor. / Push through your front heel.
Stand with the dumbbells at your sides; Step back and lower your knee; Drive back to standing
Walking lunge | walking lunges | db | pair | reps side | Quads, Glutes
Take long, steady steps. / Keep your torso upright.
Hold the dumbbells at your sides; Step forward into a lunge; Bring your back foot through into the next step
Lateral lunge | side lunge, side lunges, lateral lunges | db | one | reps side | Quads, Glutes
Sit into one hip, other leg straight. / Keep your chest up.
Hold one dumbbell at your chest; Step wide and sit into that hip; Push back to standing
Step-up | step up, step ups, step-ups, dumbbell step-up | db+bench | pair | reps side | Quads, Glutes
Whole foot on the bench. / Don't push off your back foot.
Stand facing the bench; Step up with one foot and stand tall; Lower slowly with the same leg
Wall sit | wall sits | bw | bw | time | Quads
Thighs parallel, back flat on the wall. / Breathe and stay low.
Lean against a wall; Slide down until your knees are at ninety degrees; Hold
Romanian deadlift | rdl, rdls, dumbbell rdl, stiff leg deadlift, db rdl | db | pair | reps | Hamstrings, Glutes
Push your hips back, soft knees. / Weights stay close to your legs.
Stand with the dumbbells in front of your thighs; Push your hips back until your hamstrings stretch; Squeeze your glutes to stand
Dumbbell deadlift | deadlift, deadlifts, db deadlift | db | pair | reps | Hamstrings, Glutes, Back
Flat back, shoulders over the weights. / Push the floor away.
Stand with the dumbbells beside your feet; Hinge and bend your knees to grip them; Stand up tall
Single-leg deadlift | single leg rdl, single leg romanian deadlift, one leg deadlift | db | one | reps side | Hamstrings, Glutes
Keep your hips square to the floor. / Reach your back heel behind you.
Hold a dumbbell and stand on one leg; Hinge forward as your back leg rises; Return to standing with control
Hip thrust | hip thrusts, dumbbell hip thrust, db hip thrust | db+bench | one | reps | Glutes, Hamstrings
Chin tucked, ribs down. / Squeeze your glutes at the top for a second.
Rest your upper back on the bench with a dumbbell on your hips; Drive your hips up until your body is flat; Lower with control
Glute bridge | glute bridges, bridge, dumbbell glute bridge | bw | bw | reps | Glutes, Hamstrings
Drive through your heels. / Pause and squeeze at the top.
Lie on your back with your knees bent; Lift your hips until your body is straight; Lower slowly
Single-leg glute bridge | single leg bridge, one leg glute bridge | bw | bw | reps side | Glutes, Hamstrings
Keep your hips level. / Push through your heel.
Lie on your back with one leg raised; Lift your hips with the other leg; Lower slowly
Calf raise | calf raises, standing calf raise, dumbbell calf raise | db | pair | reps | Calves
All the way up on your toes. / Pause at the top, slow on the way down.
Stand with the dumbbells at your sides; Rise onto your toes; Lower your heels slowly
Dumbbell thruster | thruster, thrusters | db | pair | reps | Quads, Shoulders
Use your legs to launch the weights. / Breathe out as you press.
Hold the dumbbells at your shoulders; Squat down; Stand up fast and press overhead in one motion
Dumbbell snatch | db snatch | db | one | reps side | Full body
Pull it close to your body. / Punch up and lock out.
Start with one dumbbell between your feet; Drive up and pull it past your chest; Catch it overhead with a straight arm
Dumbbell clean and press | db clean and press | db | pair | reps | Full body
Drive with your hips, not your arms. / Brace before you press.
Start with the dumbbells at your thighs; Jump them up to your shoulders; Press overhead, then lower
Farmer carry | farmers carry, farmer's carry, farmers walk, farmer walk | db | pair | time | Forearms, Core
Stand tall, shoulders back. / Short, quick steps.
Pick up heavy dumbbells; Walk with a tall posture; Set them down with a flat back
Suitcase carry | suitcase hold | db | one | time side | Core, Forearms
Don't lean to either side. / Squeeze the handle hard.
Hold one weight at your side; Walk or stand tall without leaning; Switch hands
Kettlebell swing | kb swing, swings, kettlebell swings, russian swing | kb | one | reps | Glutes, Hamstrings
Snap your hips, arms just guide it. / Hinge, don't squat.
Hike the kettlebell back between your legs; Snap your hips to float it to chest height; Let it fall back into the next hinge
One-arm kettlebell swing | single arm swing, one arm swing, single arm kettlebell swing | kb | one | reps side | Glutes, Hamstrings
Keep your shoulders square. / Snap your hips hard.
Hike the kettlebell back with one hand; Drive your hips to float it up; Keep your shoulder packed as it falls
Kettlebell clean | kb clean, kettlebell cleans | kb | one | reps side | Full body
Keep it close, zip up a jacket. / Let the bell roll softly onto your arm.
Swing the kettlebell back; Drive your hips and pull it close; Catch it at your shoulder
Kettlebell press | kb press, kettlebell overhead press | kb | one | reps side | Shoulders, Triceps
Squeeze your glutes and your free fist. / Press straight up, wrist stacked.
Hold the kettlebell at your shoulder; Press overhead; Lower slowly to your shoulder
Kettlebell clean and press | kb clean and press, clean and press | kb | one | reps side | Full body
Clean, pause, then press. / Keep your ribs down.
Clean the kettlebell to your shoulder; Press it overhead; Lower to your shoulder and back into the swing
Kettlebell snatch | kb snatch, snatch | kb | one | reps side | Full body
Punch your hand through at the top. / Keep the bell close.
Swing the kettlebell back; Drive it up in one motion; Lock out overhead
Kettlebell deadlift | kb deadlift, sumo deadlift | kb | one | reps | Glutes, Hamstrings
Hips back, shoulders above the handle. / Push the floor away.
Stand over the kettlebell; Hinge to grip the handle; Stand tall and squeeze your glutes
Kettlebell row | kb row | kb | one | reps side | Back, Biceps
Flat back, elbow to your hip. / Pause at the top.
Hinge with one hand on your thigh or a bench; Row the kettlebell to your hip; Lower slowly
Kettlebell front squat | kb front squat, rack squat | kb | one | reps side | Quads, Glutes
Elbow tucked, chest tall. / Don't lean away from the weight.
Hold the kettlebell at one shoulder; Squat to parallel; Stand tall, then switch sides after your reps
Turkish get-up | turkish get up, get up, tgu, get-up | kb | one | reps side | Full body, Core
Eyes on the bell, arm locked. / Slow and steady, one step at a time.
Lie down with the kettlebell pressed up; Roll to your elbow, hand, then sweep your leg to kneel; Stand up, then reverse every step
Kettlebell halo | halo, halos | kb | one | reps | Shoulders, Core
Circle close around your head. / Keep your ribs still.
Hold the kettlebell upside down at your chest; Circle it around your head; Alternate directions
Kettlebell windmill | windmill | kb | one | reps side | Core, Shoulders
Watch the bell the whole time. / Push your hip out behind you.
Press the kettlebell overhead; Hinge and slide your free hand down your leg; Stand back up
Plank | planks, front plank, forearm plank | bw | bw | time | Core
Squeeze your glutes and pull your ribs down. / Don't let your hips sag.
Rest on your forearms and toes; Keep a straight line from head to heels; Hold and breathe
Side plank | side planks | bw | bw | time side | Core
Lift your hips high. / Stack your shoulder over your elbow.
Lie on one side on your forearm; Lift your hips into a straight line; Hold, then switch sides
Dead bug | dead bugs, deadbug | bw | bw | reps | Core
Lower back pressed into the floor. / Move slowly and breathe out.
Lie on your back with your arms and knees up; Lower the opposite arm and leg; Return and switch
Bird dog | bird dogs | bw | bw | reps side | Core, Back
Reach long, hips level. / Pause for a second at full reach.
Start on your hands and knees; Reach the opposite arm and leg out; Return without twisting
Hollow hold | hollow body hold | bw | bw | time | Core
Lower back flat on the floor. / Arms and legs long.
Lie on your back; Lift your shoulders and legs a little off the floor; Hold and breathe
Russian twist | russian twists | db | one | reps | Core
Turn your chest, not just your arms. / Sit tall as you twist.
Sit leaning back with your knees bent; Hold a weight and rotate to one side; Rotate to the other side, counting both as one rep
Leg raise | leg raises, lying leg raise | bw | bw | reps | Core
Press your lower back down. / Lower your legs slowly.
Lie on your back with your legs straight; Raise them until they point up; Lower without touching the floor
Bicycle crunch | bicycle crunches, bicycles | bw | bw | reps | Core
Elbow to the opposite knee. / Slow and controlled.
Lie on your back with your hands by your ears; Bring one elbow to the opposite knee; Switch sides, counting both as one rep
Crunch | crunches, sit up, sit-up, sit ups, situps | bw | bw | reps | Core
Curl your ribs towards your hips. / Don't pull on your neck.
Lie on your back with your knees bent; Curl your shoulders off the floor; Lower slowly
Mountain climber | mountain climbers | bw | bw | time | Core, Cardio
Shoulders over your wrists. / Quick feet, steady hips.
Start in a push-up position; Drive one knee towards your chest; Switch legs quickly
Burpee | burpees | bw | bw | reps | Full body, Cardio
Find a pace you can hold. / Land softly.
Drop your hands to the floor and jump your feet back; Lower your chest to the floor and push up; Jump your feet in and jump up
Jumping jack | jumping jacks, star jumps | bw | bw | time | Cardio
Stay light on your feet. / Arms all the way up.
Stand with your arms at your sides; Jump your feet out as your arms go up; Jump back in
High knees | high knee | bw | bw | time | Cardio
Knees to hip height. / Pump your arms.
Stand tall; Run in place, lifting your knees high; Stay on the balls of your feet
Jump squat | squat jump, jump squats, squat jumps | bw | bw | reps | Quads, Cardio
Land softly with bent knees. / Explode up.
Squat down; Jump as high as you can; Land softly into the next squat
Superman | supermans, supermans hold | bw | bw | reps | Back, Glutes
Lift your chest and thighs together. / Pause at the top.
Lie face down with your arms out in front; Lift your arms, chest and legs; Lower slowly
Bear crawl | bear crawls | bw | bw | time | Core, Shoulders
Knees one inch off the floor. / Keep your back flat like a table.
Start on your hands and toes with your knees bent; Crawl with the opposite hand and foot; Keep your hips low and steady
Inchworm | inchworms, walkout, walkouts | bw | bw | reps | Full body
Walk your hands out to a plank. / Legs as straight as you can.
Stand and fold forward to touch the floor; Walk your hands out to a plank; Walk them back and stand
World's greatest stretch | worlds greatest stretch, spiderman stretch | bw | bw | reps side | Mobility
Long lunge, chest open. / Reach for the ceiling.
Step into a deep lunge with your hands inside your foot; Rotate and reach one arm up; Return and repeat
Cat cow | cat-cow, cat cows | bw | bw | reps | Mobility
Move with your breath. / Round up, then let your belly drop.
Start on your hands and knees; Round your back towards the ceiling; Let your belly drop and look up
Band pull-apart | pull aparts, band pull apart | bw | bw | reps | Shoulders, Back
Squeeze your shoulder blades. / Keep your arms straight.
Hold a band at shoulder height; Pull it apart to your chest; Return slowly
Pull-up | pullup, pull ups, pullups, chin up, chin-up, chin ups | bw | bw | reps | Back, Biceps
Start from a full hang. / Drive your elbows to your ribs.
Hang from the bar; Pull until your chin clears it; Lower all the way down
`;

export const slug = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const norm = s => slug(s).replace(/-/g, ' ');

export const EXERCISES = (() => {
  const lines = RAW.trim().split('\n');
  const out = [];
  for (let i = 0; i + 2 < lines.length; i += 3) {
    const [name, aliases, equip, load, kind, muscles] = lines[i].split('|').map(s => s.trim());
    out.push({
      id: slug(name), name, load,
      aliases: aliases.split(',').map(s => s.trim()),
      equip: equip.split('+'),
      kind: kind.startsWith('time') ? 'time' : 'reps',
      perSide: kind.endsWith('side'),
      muscles: muscles.split(',').map(s => s.trim()),
      cues: lines[i + 1].split(' / ').map(s => s.trim()),
      steps: lines[i + 2].split(';').map(s => s.trim()),
    });
  }
  return out;
})();

const byKey = new Map();
for (const e of EXERCISES) for (const k of [e.name, ...e.aliases]) {
  const n = norm(k);
  if (!byKey.has(n)) byKey.set(n, e);
}

/** Exact match on a name or alias, ignoring case, punctuation and a plural "s". */
export function findExercise(name) {
  const n = norm(name || '');
  return byKey.get(n) || byKey.get(n.replace(/s$/, '')) || byKey.get(n.replace(/es$/, ''))
    || byKey.get(n.replace(/\bdb\b/g, 'dumbbell').replace(/\bkb\b/g, 'kettlebell')) || null;
}

/** Letters to add, drop, change or swap to get from a to b */
function edits(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const vocab = new Set([...byKey.keys()].flatMap(k => k.split(' ')).flatMap(w => [w, `${w}s`]));
/**
 * The exercise a misspelled name most likely means, or null. Careful on purpose: words must line up one to one, start with
 * the same letter, and a correctly spelled word is never changed, so "hack squat" does not become some other squat.
 */
export function guessExercise(name) {
  if (findExercise(name)) return null;
  const typed = norm(name || '').replace(/\bdb\b/g, 'dumbbell').replace(/\bkb\b/g, 'kettlebell').split(' '); let best = null, cost = 9, tie = false;
  for (const [key, e] of byKey) {
    const words = key.split(' '); if (words.length !== typed.length) continue;
    let sum = 0;
    for (const [i, w] of words.entries()) {
      const t = typed[i]; if (t === w || t === `${w}s`) continue;
      const n = vocab.has(t) || t[0] !== w[0] || t.length < 4 || w.length < 4 ? 9 : Math.min(edits(t, w), edits(t, `${w}s`));
      sum += n <= (w.length >= 7 ? 2 : 1) ? n : 9;
    }
    if (sum < cost) { cost = sum; best = e; tie = false; } else if (sum === cost && e !== best) tie = true;
  }
  return cost < 9 && !tie ? best : null;
}

/** Search for the picker. Every typed word must appear in the name, an alias or a muscle. */
export function searchExercises(q, equipment) {
  const words = norm(q || '').split(' ').filter(Boolean);
  const have = new Set(['bw', ...(equipment || ['db', 'kb', 'bench'])]);
  const scored = [];
  for (const e of EXERCISES) {
    const name = norm(e.name);
    const hay = [name, ...e.aliases.map(norm), ...e.muscles.map(norm)].join(' ');
    if (!words.every(w => hay.includes(w))) continue;
    const usable = e.equip.every(x => have.has(x));
    const starts = words.length && name.startsWith(words[0]) ? 0 : 1;
    scored.push([usable ? 0 : 1, starts, e.name, e]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].localeCompare(b[2]));
  return scored.map(s => s[3]);
}

export const EQUIP_LABEL = { db: 'Dumbbells', kb: 'Kettlebell', bench: 'Bench', bw: 'No equipment' };
export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Full body', 'Mobility'];
