/**
 * The local writers' room. Everything the AI can write, this file can write
 * too, so the game is complete with the network unplugged.
 */
import type { ActiveOrder, ChaserKind, Condition, OrderOutcome, OrderResult, RunSummary, Tactic, Trait, ZoneId } from '../types';
import type { ReviewKey } from './schema';

export type LocalOrder = readonly [customer: string, dish: string, note: string, traits: readonly Trait[], tip: number];

export const LOCAL_ORDERS: readonly LocalOrder[] = [
  // no traits
  ['Harpreet, Tower B', 'Rajma chawal, one plate', 'Gate code is 1234. Please act like you guessed it.', [], 1],
  ['Lalrinpuii, 2nd floor', 'Veg momos, 8 pieces', 'There are two of us. Eight divides well. Do not improve it.', [], 1.1],
  ['Mr. Kulkarni', 'Poha with extra sev', 'I will be on the balcony, looking at my watch.', [], 0.9],
  ['Tenzin, back gate', 'Thukpa mix and spring onion', 'The front gate is for people who have the app open.', [], 1.1],
  ['Joseph uncle, No. 14', 'Appam, set of six', 'Last rider ate one. I count now.', [], 1],
  ['Zoya, exam hall side', 'Two blue pens, one samosa', 'The pens are urgent. The samosa is emotional.', [], 1.2],
  ['Debjani, flat 4C', 'Luchi and aloor dom', 'Leave it with the guard. He knows about us.', [], 1],
  ['Bilal from accounts', 'Egg roll, no onion', 'I am in a meeting. Pass it through the grille.', [], 1.1],
  ['Nandini, 5th floor', 'Curd rice', 'Lift is resting. So am I. Please come up.', [], 1.3],
  ['Pinto Tailors', 'Vada pav x5', 'Four for the staff. One never happened.', [], 1],
  ['Sukanya, PG room 9', 'Bread, milk, one lemon', 'Aunty locks the gate at ten. She enjoys it.', [], 1.1],
  ['Arvind, new tenant', 'One light bulb', 'You will recognise the house. It is the dark one.', [], 1.2],
  ['Merlin, ground floor', 'Banana chips, family pack', 'Family is away. No questions.', [], 1],
  ['Society Secretary', 'Marie biscuits, 6 packs', 'For the annual meeting. Expect shouting. Ignore it.', [], 0.8],
  // one trait
  ['Farah, 3rd floor', 'Birthday cake, 1 kg', 'The name is spelled right for once. Do not smudge it.', ['fragile'], 1.4],
  ['Ritu and four others', 'Pani puri, 40 pieces', 'We ordered puris, not powder.', ['fragile'], 1.2],
  ['Mr. Thomas, retired', 'Eggs, two dozen', 'I will be holding each one up to the light.', ['fragile'], 1.1],
  ['Ishaan, new flat', 'Six steel-rimmed glasses', 'We are drinking water out of a pressure cooker.', ['fragile'], 1.2],
  ['Gulnaz, 1st floor', 'Papad, large pack', 'My mother can hear a papad crack from the kitchen.', ['fragile'], 1.1],
  ['Venkat, top floor', 'Chicken biryani, full', 'If the steam is gone, so is my mood.', ['hot'], 1.3],
  ['Night guard Bahadur', 'Paneer paratha', 'Winter duty. I plan to hold it before I eat it.', ['hot'], 1.2],
  ['Shruti, block 7', 'Idli sambar, two sets', 'Cold idli is a paperweight. I already have one.', ['hot'], 1.1],
  ['Imran, shop no. 12', 'Seekh kebab rolls x3', 'The queue here is watching me wait.', ['hot'], 1.2],
  ['Paromita, 6B', 'Khichdi and begun bhaja', 'It is raining in my heart. Bring it hot.', ['hot'], 1.1],
  ['Kabir, age 9', 'Mango kulfi x2', 'Papa thinks I ordered one.', ['cold'], 1.2],
  ['Dr. Sheikh, clinic', 'Vanilla tub, 1 litre', 'Tonsil patient waiting. He is six and very firm.', ['cold'], 1.4],
  ['Divya, terrace', 'Falooda, tall', 'By the time I climb down it will be a drink. Hurry.', ['cold'], 1.2],
  ['Moses, badminton court', 'Lemon ice, 4 cups', 'We are losing. This is for morale.', ['cold'], 1.1],
  ['Mrs. Iyer, 2A', 'Rasam, one litre', 'I tied the lid with thread. Respect the thread.', ['spill'], 1.2],
  ['Stand-up at Desk 40', 'Cutting chai x8', 'Eight people. Eight chais. Not seven and a wet bag.', ['spill'], 1.2],
  ['Omkar, hostel', 'Misal, extra rassa', 'The rassa goes in me, not on the bag.', ['spill'], 1.1],
  ['Lobsang, 3rd floor', 'Hot and sour soup', 'Last time I received a hot and sour bag.', ['spill'], 1.2],
  ['Hema, back lane', 'Dal, family size', 'Drive like the dal is your boss.', ['spill'], 1],
  ['Yoga Room, 1st floor', 'Water can, 20 litres', 'We would lift it ourselves but we are relaxing.', ['heavy'], 1.3],
  ['Mr. Dsouza', 'Atta 10 kg, rice 10 kg', 'No lift. There used to be hope, also gone.', ['heavy'], 1.4],
  ['Gurleen, home gym', 'One dumbbell, 15 kg', 'Yes, one. The other comes on Friday.', ['heavy'], 1.3],
  ['Aslam, wedding tent', 'Onions, one sack', 'Two hundred guests. One cook. He is already crying.', ['heavy'], 1.2],
  ['Bindu, 4th floor', 'Dried prawns, 500 g', 'Neighbours have a group chat about me. Be quick.', ['smelly'], 1.2],
  ['Tarun and dog', 'Fish fry, two plates', 'My dog ordered this. I only have the phone.', ['smelly'], 1.1],
  ['Rongsen, corner house', 'Bamboo shoot pickle', 'Double-bagged. The street will still know.', ['smelly'], 1.2],
  ['Mrs. Pereira', 'Bombay duck, dry', 'It is a fish. Please do not call to discuss it.', ['smelly'], 1.1],
  ['Aditi, 2nd floor', 'Nappies, one pack', 'Baby slept four minutes ago. Do not end this.', ['quiet'], 1.5],
  ['Sameer, room 5', 'Midnight noodles', 'Roommate has an interview at 8. No horn.', ['quiet'], 1.2],
  ['Library desk', 'Lemon tea', 'We can hear you thinking about the horn.', ['quiet'], 1.2],
  ['Mrs. Banerjee', 'Blood pressure strips', 'Husband is asleep in front of the news. Let him.', ['quiet'], 1.3],
  ['Corporate, 9th floor', 'Lunch for the board', 'They cut the budget at two. Be there before.', ['vip'], 1.5],
  ['The groom, Hall 3', 'One safety pin', 'I am standing very still.', ['vip'], 1.6],
  ['Principal, main office', 'Trophy polish and laddoos', 'Chief guest is already early. We are not.', ['vip'], 1.4],
  ['Chandru Hardware', 'Tea and two buns', 'Cash only. The bun is on trial.', ['cash'], 1.1],
  ['Kamala, ironing stall', 'Lemon rice', 'I pay in coins. We will count together.', ['cash'], 1.2],
  ['Irfan, cycle repair', 'Keema pav', 'Have change for 500. Nobody ever has change.', ['cash'], 1.2],
  // two traits
  ['Meher, 7th floor', 'Three-tier jelly', 'It is alive. Keep it that way. Baby asleep also.', ['fragile', 'quiet'], 1.6],
  ['Anbu and family', 'Sambar bucket, 5 litres', 'It has a handle. That is the only safety feature.', ['spill', 'heavy'], 1.5],
  ['Studio 2, recording', 'Four filter coffees', 'Red light means recording. No horn, no puddle.', ['spill', 'quiet'], 1.5],
  ['Christopher, 1B', 'Crab curry, claws on', 'It leaks and it smells. We love it.', ['spill', 'smelly'], 1.4],
  ['Ananya, rooftop party', 'Ice cream cake', 'It has a sparkler. It has twelve minutes.', ['fragile', 'cold'], 1.6],
  ['Old Boys reunion', 'Mutton biryani, one deg', 'Twenty uncles, one pot. Bring change for 2000.', ['hot', 'cash'], 1.5],
  ['Saroja, sweet shop', 'Milk, 40 litres', 'We pay cash, and we weigh it.', ['heavy', 'cash'], 1.4],
  ['Hall manager, Gate 1', 'Chocolate fountain, full', 'The bride chose it. Nobody else is at fault yet.', ['spill', 'vip'], 1.7],
  ['Rohan, 12th floor', 'Aquarium, 20 litres', 'No fish yet. Give them a reason to come.', ['fragile', 'heavy'], 1.6],
  ['Bosco, beach road', 'Fried bombil, hot', 'Every dog here knows my order. Good luck.', ['hot', 'smelly'], 1.4],
  ['Mrs. Rao, music class', 'Glass bangles, 6 dozen', 'Class is on. We should not hear you or them.', ['fragile', 'quiet'], 1.6],
  ['Rukhsana, stall 8', 'Kulfi sticks x50', 'I pay cash on arrival. Not for soup.', ['cold', 'cash'], 1.5],
  ['Regional Head', 'Prawn platter, chilled', 'The client is allergic. To waiting.', ['cold', 'vip'], 1.7],
  ['Jignesh, 3rd floor', 'Undhiyu, 3 kg pot', 'Mother-in-law made it. She is tracking you too.', ['hot', 'heavy'], 1.5],
];

export const LOCAL_REVIEWS: Record<ReviewKey, readonly string[]> = {
  perfect: [
    'Early. I was still in a towel. Five stars, some regret.',
    'Ordered {dish}. Received {dish}. I did not know this was possible.',
    'The guard saluted him. The guard has never saluted me.',
    'Arrived before I finished telling my wife it would be late.',
    'Came so fast I checked whether I had ordered it yesterday.',
    'Nothing to complain about. I have looked twice.',
    'My mother asked if he is married. That is her five stars.',
    'Reached {drop} before the OTP did.',
    'I have shown the bag to the neighbours. Not a mark on it.',
    'I had set aside the evening to be angry. Now I am free.',
  ],
  good: [
    'Food came. No complaints. This is my longest review.',
    'One star less because he looked happier than me.',
    'Good. The bag was slightly philosophical but intact.',
    'He found {drop} without calling me six times. Respect.',
    'Four stars. I keep the fifth at home for safety.',
    'Everything there, in roughly the order I ordered it.',
    'Rider was breathing heavily. {Dish} was not. Good.',
    'On time by my watch, which is slow, but still.',
    'Solid work. The packet and I have both seen worse.',
  ],
  late: [
    'I ordered dinner. This is now breakfast. Same {dish}.',
    'He said two minutes. He did not say which two.',
    'I watched his dot circle the block like it was a temple.',
    'My hunger came, waited and left.',
    'We ate the emergency biscuits. All of them.',
    'I have aged. The {dish} also.',
    'The map said "arriving". The map is an optimist.',
    'I learnt my neighbour\'s name while waiting. It is Suresh.',
    'By the time it reached {drop} we had made up and fought again.',
  ],
  damaged: [
    '{Dish}, now in kit form.',
    'All the ingredients arrived. Not in their original positions.',
    'The box had a corner. It now has several.',
    'It looked at me from the bag and asked for help.',
    'I ate it with my eyes closed. Taste is fine. Sight is not.',
    'Was this delivered or was it thrown from {drop}?',
    'Order was complete, in the way a jigsaw is complete.',
    'He said "slight impact". The spoon is bent, sir.',
    'The photo on the app and my plate should never meet.',
  ],
  ruined: [
    'I received a bag. The bag had memories of food.',
    'The {dish} did not survive. We observed a short silence.',
    'Support asked for a photo. I sent a photo of my empty plate.',
    'I am told it was {dish}. I will have to believe them.',
    'We had toast. It was a quiet dinner.',
    'My refund arrived before the rider. At least that was hot.',
    'He cancelled, I cancelled, the food cancelled itself.',
    'What reached {drop} was mostly an apology.',
  ],
  stolen: [
    'A different rider ate my {dish}. He rated it four stars.',
    'My order was delivered. To a man named Bunty.',
    'I saw my {dish} go past the window, on the wrong scooter.',
    'Tracking says "delivered". It does not say to whom.',
    'Two riders came for one order. Neither had it after.',
    'The other app offered to sell me my own dinner.',
    'I would like to report a theft and also my hunger.',
    'Somebody is enjoying my {dish}. I hope it is too salty.',
  ],
  honked: [
    'I wrote "quiet please". He played the full horn solo.',
    'Now everyone is awake and nobody is speaking to me.',
    'The note was one line. The horn was also one line. Louder.',
    'The {dish} was fine. The whole building came down to see it.',
    'Horn at the gate. Lights on in eleven flats. I counted.',
    'I asked for silence and got a wedding entry.',
    'Delivered the food, and also my neighbours, to my door.',
    'Good delivery. I am typing this over the crying.',
  ],
};

/** Details worth a line of their own. Picked before the general table when they fit. */
const BITTEN = [
  'He arrived with a dog on his shoe. We gave the dog water.',
  'Rider had {bites} on his trousers. Food had none. Priorities.',
  'He handed me the {dish} and asked if I had a bandage.',
  'There are teeth marks on the bill. I am keeping it.',
];
const TRAIT_LINES: Partial<Record<Trait, { good?: string[]; bad?: string[] }>> = {
  fragile: { good: ['Not one crack. I checked with a torch.', 'It came in one piece. I had made peace with three.'], bad: ['Fragile was written on it. In capitals. In red.', 'It is now many small {dish}s.'] },
  hot: { good: ['Still steaming. I burnt my tongue. Thank you.'], bad: ['Hot on the app. Room temperature in the room.'] },
  cold: { good: ['Still frozen. My freezer is embarrassed.'], bad: ['Ordered it cold. Drank it warm, with a spoon.'] },
  spill: { good: ['Not a drop out. I turned the bag upside down to be sure.'], bad: ['The bag had more of it than the box did.', 'I wrung out the bill to read the total.'] },
  heavy: { good: ['Carried it like a pillow. I pulled my back taking it from him.'], bad: ['It was heavy when it left. Some of it is on the road.'] },
  smelly: { good: ['It arrived with four dogs and a fan following. Well packed.'], bad: ['The smell came on time. The rest did not.'] },
  quiet: { good: ['Did not hear him come or go. Checked the bag was real.'] },
  vip: { good: ['The board approved lunch. First thing all quarter.'], bad: ['We served water to the chief guest. With confidence.'] },
  cash: { good: ['He had change for 500. I have told my family about him.'], bad: ['He did have exact change. That was the good part.'] },
};

export function lowerFirst(s: string): string { return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; }

export function localReview(o: Pick<ActiveOrder, 'spec' | 'drop'>, r: Pick<OrderResult, 'outcome' | 'delivered' | 'honkedAtDrop' | 'bites'>, rand: () => number, used: Set<string>): string {
  const t = o.spec.traits, pools: string[][] = [];
  if (r.delivered && r.honkedAtDrop && t.includes('quiet')) pools.push([...LOCAL_REVIEWS.honked]);
  if (r.delivered && r.bites > 0 && rand() < 0.75) pools.push(BITTEN);
  const good = r.outcome === 'perfect' || r.outcome === 'good', bad = r.outcome === 'damaged' || (r.outcome === 'late' && (t.includes('hot') || t.includes('cold')));
  if ((good || bad) && rand() < 0.6) pools.push(t.flatMap((x) => (good ? TRAIT_LINES[x]?.good : TRAIT_LINES[x]?.bad) ?? []));
  const table = [...LOCAL_REVIEWS[r.outcome]];
  pools.push(table);
  let line: string | undefined;
  for (const p of pools) { const fresh = p.filter((x) => !used.has(x)); if (fresh.length) { line = fresh[Math.floor(rand() * fresh.length)]; break; } }
  if (!line) { for (const x of table) used.delete(x); line = table[Math.floor(rand() * table.length)]; }
  used.add(line);
  const dish = o.spec.dish;
  return line.replaceAll('{dish}', lowerFirst(dish)).replaceAll('{Dish}', dish).replaceAll('{drop}', o.drop.name)
    .replaceAll('{bites}', r.bites === 1 ? 'one bite' : `${r.bites} bites`);
}

// ------------------------------------------------------------------- grudges

export const ZONE_NAMES: Record<ZoneId, string> = {
  main: 'the main road', market: 'the market', colony: 'the colony', underpass: 'the underpass', maidan: 'the maidan', beach: 'the beach road', hub: 'the depot', street: 'the back streets',
  harbour: 'the harbour', oldtown: 'the old town', techpark: 'the tech park', fair: 'the fairground',
};
/** The word that goes before each place, so a line reads right whether the place is a road, a park or several streets. */
const ZONE_AT: Record<ZoneId, string> = { main: 'on', market: 'in', colony: 'in', underpass: 'in', maidan: 'on', beach: 'on', hub: 'at', street: 'in', harbour: 'at', oldtown: 'in', techpark: 'in', fair: 'at' };
export const NEMESIS_NAMES: Record<ChaserKind, string> = { cop: 'SI Verghese', dogs: 'The Colony Gang', uncle: 'Uncle Mathur', rival: 'Bunty from QuikQuik' };

/** {zone} is where you hide or ride most, {side} is the way you turn. Lines whose slot is unknown are skipped. */
export const GRUDGE_LINES: Record<ChaserKind, Partial<Record<Tactic, readonly string[]>>> = {
  cop: {
    roadblock_favourite: ['Every time, {zone}. I have ordered barricades for it.', 'I have put a barricade {at} {zone}. I signed for it myself.', 'Always {side}, you people. Now there is a barricade on the {side}.', 'Nice riding. I filed it. Then I filed for a barricade.'],
    wait_at_favourite: ['You run to {zone}. I will be there, with tea.', '{Zone} again? I will save petrol and wait.', 'Always a {side} turn. I will be standing on your {side}.', 'I am too old to chase. I am the right age to wait.'],
    early_backup: ['Last time I came alone. That is in the report. Not again.', 'You lost me {at} {zone}. I have told my colleagues.', 'All that drifting. I have asked for a second jeep to watch.'],
    cut_through_market: ['You take the long way. I take the market.', 'Everyone clears the market for a jeep. Ask the fish sellers.', '{Side} turn, {side} turn. I will just come through the market.'],
  },
  dogs: {
    split_flank: ['You always turn {side}. Half of us will be there.', 'We talked. Two behind you, two on your {side}.', 'One bark from the left. The bite comes from the right.', 'You drift, we split. We voted.'],
    ambush_lane: ['We know you like {zone}. We sleep there now.', '{Zone}? All ours. You are just the food that visits.', 'We will not bark first this time. We discussed it.'],
    long_leash: ['We stopped at the corner last time. Corners are cancelled.', 'You thought we get tired near {zone}. We thought so too.', 'You are fast. We have nothing else on today.'],
    bigger_pack: ['We told our cousins about you. They are free.', 'You got away {at} {zone}. So we held interviews.', 'You drift nicely. Everyone is coming to see.'],
  },
  uncle: {
    spawn_on_sight: ['I know your scooter. I know your face. I know my paint.', 'I have parked facing {zone}. The engine is on.', 'That scratch is three inches. I measure it daily.'],
    take_shortcut: ['Thirty years I live here. You think I do not know {zone}?', 'You turn {side} every time. There is a lane for that.', 'You slide around corners. I will go straight, like a decent man.'],
    brake_check: ['You overtake like that? Let us see you stop like that.', 'You like it close to my bumper? Come. Meet the bumper.', 'I will be in front of you {at} {zone}. Driving slowly.'],
  },
  rival: {
    faster_steal: ['Saw you {at} {zone}. I will hold the bag for you, bro.', 'You drift, the bag swings. Very easy to reach, bro.', 'No hard feelings, yaar. I have been practising the grab.'],
    block_drop: ['You do the riding, I will meet you at the door.', 'You love {zone}. I love waiting at the gate.', 'I told your customer I am you. She was very sweet.'],
    shadow_you: ['Do not look back, bro. Actually look, I am waving.', 'You go {side}, I go {side}. We are basically friends.', 'I will ride behind you through {zone}. For company.'],
  },
};

export interface Habits { side: 'left' | 'right' | null; sideShare: number; driftShare: number; favourite: ZoneId | null; hideout: ZoneId | null; topSpeed: number }

/** Rule-based counter to the way this player rides. Prefers a tactic the chaser did not use last time. */
export function localTactic(kind: ChaserKind, h: Habits, s: { wrecks: number; nearMisses: number; stolen: boolean }, last: Tactic | null): Tactic {
  const rank: Tactic[] = [];
  if (kind === 'cop') {
    if (h.hideout) rank.push('roadblock_favourite', 'wait_at_favourite');
    if (h.favourite === 'market' || h.driftShare > 0.25) rank.push('cut_through_market');
    if (s.wrecks > 1) rank.push('early_backup');
    rank.push('wait_at_favourite', 'early_backup');
  } else if (kind === 'dogs') {
    if (h.side) rank.push('split_flank');
    if (h.favourite || h.hideout) rank.push('ambush_lane');
    if (s.wrecks > 1) rank.push('bigger_pack');
    rank.push('long_leash', 'bigger_pack');
  } else if (kind === 'uncle') {
    if (s.nearMisses > 6) rank.push('brake_check');
    if (h.side || h.driftShare > 0.25) rank.push('take_shortcut');
    rank.push('spawn_on_sight', 'brake_check');
  } else {
    if (!s.stolen) rank.push('faster_steal');
    if (h.favourite || h.hideout) rank.push('block_drop');
    rank.push('shadow_you', 'block_drop');
  }
  return rank.find((t) => t !== last) ?? rank[0];
}

const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

export function localGrudge(kind: ChaserKind, tactic: Tactic, h: Habits, rand: () => number, avoid = ''): string {
  const zone = h.hideout ?? h.favourite;
  const lines = GRUDGE_LINES[kind][tactic] ?? [];
  const fill = (l: string): string => {
    const z = zone ? ZONE_NAMES[zone] : '', s = h.side ?? '';
    return l.replaceAll('{at}', zone ? ZONE_AT[zone] : 'at').replaceAll('{zone}', z).replaceAll('{Zone}', z && cap(z)).replaceAll('{side}', s).replaceAll('{Side}', s && cap(s));
  };
  const usable = lines.filter((l) => (zone || !/\{zone\}/i.test(l)) && (h.side || !/\{side\}/i.test(l)) && (h.driftShare > 0.12 || !/drift/i.test(l)));
  const named = usable.filter((l) => /\{|drift/i.test(l)).map(fill).filter((l) => l !== avoid);
  const all = named.length ? named : usable.map(fill).filter((l) => l !== avoid);
  return all.length ? all[Math.floor(rand() * all.length)] : 'I remember you.';
}

// ------------------------------------------------------------------- debrief

const DISPATCH: Record<RunSummary['cause'], readonly string[]> = {
  busted: ['We have told the police you are an independent contractor.', 'Your impounded scooter still counts as online. Please accept orders.', 'Being arrested is not a valid reason for a break.'],
  wrecked: ['We are sorry about the crash. How would you rate it?', 'Please return the helmet. The scooter can stay there.', 'Your accident has been recorded for quality and training.'],
  deactivated: ['Your account is resting. You are also resting, unpaid.', 'Three customers cancelled. One sent a drawing.', 'You have been deactivated. Tap here to feel valued.'],
  quit: ['You logged out. We noticed, and so did the algorithm.', 'Leaving early? Your scooter is still blinking.', 'Shift ended by rider. We did not know that was allowed.'],
};
const DISPATCH_ANY = ['You have earned a badge. It has no value.', 'Your feedback is important. We have stopped collecting it.', 'You are our top rider within forty metres.', 'New policy: smile while being chased.'];

const HEADLINES: Record<RunSummary['cause'], readonly string[]> = {
  busted: ['Licence, Please', 'Known to Police', 'Helping With Inquiries', 'Parked by Force'],
  wrecked: ['Some Assembly Required', 'Gravity Collects', 'Scooter, Formerly', 'Bumper to Bumper'],
  deactivated: ['Account on Holiday', 'Rated by Everyone', 'Three Sad Dinners', 'Logged Out by Boss'],
  quit: ['Went for Chai', 'Early Finish', 'Off the Map', 'Helmet Off'],
};

function plural(n: number, one: string, many = `${one}s`): string { return `${n} ${n === 1 ? one : many}`; }

export function localHeadline(s: RunSummary, rand: () => number): string {
  if (s.isBest && s.deliveries > 2 && rand() < 0.6) return rand() < 0.5 ? 'Employee of the Hour' : 'Personal Best, Bruised';
  if (s.deliveries === 0 && s.cause !== 'quit') return rand() < 0.5 ? 'Undelivered' : 'Brief Employment';
  if (s.stats.bites >= 4 && rand() < 0.6) return 'Mostly Bitten';
  if (s.stats.wrecks >= 5 && rand() < 0.5) return 'Traffic Was a Weapon';
  const l = HEADLINES[s.cause];
  return l[Math.floor(rand() * l.length)];
}

export function localDispatch(s: RunSummary, rand: () => number): string {
  const facts: string[] = [];
  if (s.stats.redLights >= 3) facts.push(`You ran ${s.stats.redLights} red lights. We have thanked them for their patience.`);
  if (s.stats.bites >= 2) facts.push(`${plural(s.stats.bites, 'dog bite')} logged. Please do not feed the staff to the dogs.`);
  if (s.stats.propsBroken >= 12) facts.push(`${s.stats.propsBroken} items of street furniture have asked for your number.`);
  if (s.stats.chaserOnChaser >= 2) facts.push('Your pursuers crashed into each other. We have offered them jobs.');
  if (s.deliveries >= 6) facts.push(`${s.deliveries} deliveries. You qualify for a larger bag.`);
  const pool = rand() < 0.6 && facts.length ? facts : rand() < 0.75 ? DISPATCH[s.cause] : DISPATCH_ANY;
  return pool[Math.floor(rand() * pool.length)];
}

const FAIL: readonly OrderOutcome[] = ['ruined', 'damaged'];
export function localTip(s: RunSummary, h: Habits): string {
  const n = (f: (r: OrderResult) => boolean): number => s.results.filter(f).length;
  if (n((r) => r.honkedAtDrop && r.spec.traits.includes('quiet'))) return 'On quiet orders, take your thumb off the horn for the last block.';
  if (s.cause === 'busted') return 'The bust ring fills when you are slow and close. Keep moving, even badly.';
  if (n((r) => r.outcome === 'stolen')) return 'Ram the rival to get your bag back before he reaches the corner.';
  if (s.stats.bites >= 3) return 'Dogs give up when you leave their patch. Go straight, then turn.';
  if (n((r) => r.outcome === 'late') >= 2) return 'Start the drift before the corner, not in it. You keep more speed.';
  if (n((r) => FAIL.includes(r.outcome)) >= 1) return 'Walls hurt the food more than corners do. Brake for one, not both.';
  if (s.cause === 'wrecked') return 'After a hit you are safe for a second. Use it to leave, not to argue.';
  if (h.hideout) return `You always escape through ${ZONE_NAMES[h.hideout]}. They have noticed. Learn a second way.`;
  if (h.driftShare < 0.08) return 'A long drift feeds the multiplier. A short one just wears the tyre.';
  if (s.stats.wrecks < 1) return 'Let them follow you past a bus, then turn. Wrecks pay.';
  return 'Deliver while the multiplier is high. It banks at the door.';
}

export const DAILY_HEADLINES: Record<Condition, readonly string[]> = {
  clear_evening: ['Clear evening. Nothing to blame but yourself.', 'No rain, no strike, no excuse. Good riding weather.'],
  evening_rush: ['Evening rush: all offices closed at the same second.', 'Rush hour. The bus is a wall that moves sometimes.'],
  wedding_season: ['Wedding season: the band has the road, and the drummer knows.', 'Three weddings tonight. All of them are on your route.'],
  dog_day: ['The dogs slept all afternoon. They are ready to talk.', 'Dog day: every pack is up and in a mood to socialise.'],
  vip_movement: ['VIP movement: roads shut for a man who left at noon.', 'Someone important is passing. You are not that person.'],
  road_work: ['Road work: they fixed it last week. They are fixing the fix.', 'Digging today. The sign says sorry. The hole does not.'],
  match_day: ['Match day: quiet streets, then all of them at once.', 'Last over at seven. Do not be outside a tea stall.'],
};
