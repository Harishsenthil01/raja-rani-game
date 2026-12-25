import { Children, isValidElement } from 'react';
import { Animated, StyleSheet, Text as Plain } from 'react-native';
import { dress, scriptOf } from './script';
import { FONTS, real } from './type';

const rupees = (children) => (Array.isArray(children) ? children.some(rupees) : typeof children === 'string' && children.includes('₹'));

/** The script of a text, looking into the coloured words inside it as well. */
export function scriptIn(children) {
  if (typeof children === 'string') return scriptOf(children);
  if (children === null || typeof children !== 'object') return null;
  let found = null;
  Children.forEach(children, (child) => { found ??= isValidElement(child) ? scriptIn(child.props.children) : typeof child === 'string' ? scriptOf(child) : null; });
  return found;
}

/** The style a text needs: its own, that of a narrow place (type.js), or the one for Tamil or Hindi letters. */
export function lettered(style, children) {
  const script = scriptIn(children);
  if (script) return dress(StyleSheet.flatten(style) ?? {}, script);
  const flat = StyleSheet.flatten(style);
  const [name, size] = real(flat?.fontFamily);
  // Outfit has no rupee sign, and a single borrowed one looks wrong: then the whole amount is in the other font.
  const fontFamily = name.startsWith('Outfit') && rupees(children) ? FONTS.uiX : name;
  return size === 1 && fontFamily === name ? style : { ...flat, fontFamily, ...(flat.fontSize && { fontSize: flat.fontSize * size }) };
}

/** React Native's Text, which can also write Tamil and Hindi in the look of the game. Every screen uses this one. */
export default function Text({ style, children, ...rest }) {
  return <Plain style={lettered(style, children)} {...rest}>{children}</Plain>;
}

export const AnimatedText = Animated.createAnimatedComponent(Text);
