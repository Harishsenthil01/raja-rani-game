import * as Font from 'expo-font';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { Outfit_800ExtraBold } from '@expo-google-fonts/outfit/800ExtraBold';
import { Outfit_900Black } from '@expo-google-fonts/outfit/900Black';
import { NunitoSans_500Medium } from '@expo-google-fonts/nunito-sans/500Medium';
import { NunitoSans_600SemiBold } from '@expo-google-fonts/nunito-sans/600SemiBold';
import { NunitoSans_700Bold } from '@expo-google-fonts/nunito-sans/700Bold';
import { NunitoSans_800ExtraBold } from '@expo-google-fonts/nunito-sans/800ExtraBold';
import { Catamaran_500Medium } from '@expo-google-fonts/catamaran/500Medium';
import { Catamaran_600SemiBold } from '@expo-google-fonts/catamaran/600SemiBold';
import { Catamaran_700Bold } from '@expo-google-fonts/catamaran/700Bold';
import { Catamaran_800ExtraBold } from '@expo-google-fonts/catamaran/800ExtraBold';
import { Catamaran_900Black } from '@expo-google-fonts/catamaran/900Black';
import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { Poppins_800ExtraBold } from '@expo-google-fonts/poppins/800ExtraBold';

/** The app's own lettering: see type.js. (Each weight is imported by itself, or all the others would be packed into the app as well.) */
const OUTFIT = { Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold, Outfit_900Black };
/** Text fields can't be made smaller by Text.js, so the names for narrow places (type.js, `tight`) exist for them too. */
const TIGHT = Object.fromEntries(Object.entries(OUTFIT).flatMap(([name, file]) => [[`${name}_S`, file], [`${name}_M`, file]]));
export const LATIN = { ...OUTFIT, ...TIGHT, NunitoSans_500Medium, NunitoSans_600SemiBold, NunitoSans_700Bold, NunitoSans_800ExtraBold };

/** What stands in for it in Tamil and Hindi: see script.js. */
const MORE = {
  ta: { Catamaran_500Medium, Catamaran_600SemiBold, Catamaran_700Bold, Catamaran_800ExtraBold, Catamaran_900Black },
  hi: { Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold },
};
const loaded = {};
const once = (key, fonts) => (loaded[key] ??= Font.loadAsync(fonts));

/** Gets the letters of a language ready. They come with the app, so this takes a moment and no internet. */
export const loadLetters = (language) => Promise.all([once('all', LATIN), MORE[language] && once(language, MORE[language])]);
