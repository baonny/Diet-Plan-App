/** A number with its noun, plural unless it is exactly one: "1 dish", "3 dishes". */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** The counter of the proteins step: how many of the plan's days still have no protein. */
export function daysLeftWords(days: number, left: number): string {
  if (left > 0) return `${count(left, 'day')} left to share out`
  if (left === 0) return `All ${days} days planned`
  return `${count(-left, 'day')} too many. Take ${-left} off.`
}

/** What the carry-over step's button for moving and removing dishes will do, in its own words. */
export function carryWords(moving: number, leaving: number): string {
  if (leaving === 0) return `Move ${count(moving, 'dish', 'dishes')}`
  if (moving > 0) return `Move ${moving}, remove ${leaving}`
  return leaving === 1 ? 'Remove 1 dish' : `Remove all ${leaving}`
}

/** How often a group holds a recipe, for people who cannot see the badge on its card. */
export function pickedWords(picked: number): string {
  if (picked === 1) return 'Picked once.'
  return picked === 2 ? 'Picked twice.' : `Picked ${picked} times.`
}

/** What the quiet line under a group's name says after its count, when there is something to say. */
export function groupHint(
  free: number,
  fitting: number,
  days: number,
  /** False when every dish in the group is cooked or swapped, so none can be taken off. */
  canTakeOff: boolean,
): string | undefined {
  if (free === 0) return canTakeOff ? 'Full. Take one off to swap.' : 'Full.'
  if (free > 0 && fitting > 0 && fitting < days) {
    return `${count(fitting, 'recipe')} for ${days} days. Repeats are fine.`
  }
  return undefined
}

/** The warning for a group that holds more dishes than it has days, as a sync can leave it. */
export function tooManyWords(label: string, picked: number, days: number): string {
  const dishes = count(picked, 'dish', 'dishes')
  return `${label} has ${dishes} but only ${count(days, 'day')}. Take ${picked - days} off.`
}

/** Why "Surprise me" cannot run for a group, or undefined when it can. */
export function surpriseOffWords(free: number, fitting: number): string | undefined {
  if (free <= 0) return 'This group is full.'
  return fitting === 0 ? 'No recipes to pick from yet.' : undefined
}

/** Why "Surprise me for everything" cannot run, or undefined when it can. */
export function surpriseAllOffWords(free: number, canFill: boolean): string | undefined {
  if (free <= 0) return 'Every day has a dish.'
  return canFill ? undefined : 'No recipes to pick from yet.'
}
