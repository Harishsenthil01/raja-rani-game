/**
 * Every text of the app: key → [English, Tamil, Hindi]. One file for each part of the app, all in one place.
 *
 *   {name}    a gap that is filled in; the same gaps in every language
 *   one|many  two forms, chosen by {n}
 *   key_you   what is said instead when it is about the player who holds the phone ("You take 3 cards")
 *
 * Names of players and wrestlers, card values and numbers are not translated. server/test/language.test.js
 * checks that no text is missing in a language, that the gaps match, and that the code only uses keys that exist.
 */
import account from './account';
import ace from './ace';
import bingo from './bingo';
import common from './common';
import computer from './computer';
import cricket from './cricket';
import privacy from './privacy';
import raja from './raja';
import server from './server';
import wwe from './wwe';

const AREAS = { common, account, computer, raja, wwe, bingo, ace, cricket, server, privacy };

export const DICTIONARY = Object.fromEntries(Object.entries(AREAS).flatMap(([area, rows]) => Object.entries(rows).map(([key, texts]) => [`${area}.${key}`, texts])));
