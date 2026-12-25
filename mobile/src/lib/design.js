/**
 * The measures of the whole app, in one place. Every screen, card, button and pop-up takes its spacing and its size from
 * here; colours come from the theme of the game (kit/index.js) and letters from type.js.
 */

/** The space between things. xs: an icon and its word. sm: a title and its line. md: inside a card. lg: the edge of the screen, between cards. xl: around something that stands alone. */
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const SIZE = {
  page: 640, // no wider than this on tablets
  bar: 56, // the title bar, below the phone's own status bar
  icon: 42, // round buttons in the title bar
  btn: { sm: 40, md: 50, lg: 56 },
  input: 50,
  chip: 42,
  face: 42, // a player in a list
  popup: 440, // pop-ups are never wider
};

/** Round corners. A game may ask for less (`round`) or for slanted shapes (`slant`). */
export const RADIUS = { chip: 21, input: 14, option: 16, card: 18, popup: 22 };

/** Letters on a button, by its size. */
export const BTN_TEXT = { sm: 15, md: 17, lg: 19 };
