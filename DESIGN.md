# Demi

Today answers one question first. What does Miso need? Put one care action beside **Share Miso**. Keep the cat, bowl and yarn directly interactive. Sleep and caffeine can change his expression. Caring for him never requires logging a drink, reporting good sleep or joining a group.

## Art direction

Demi takes its name from the little demitasse cup beside the wordmark. The short name also hints at the half-life behind the caffeine forecast. The scarf, heart marks and forecast use the same two inks. Keep the [illustrations](src/art/press) local for offline play and postcards.

Use [shared colors](src/styles/club.css) and [phone and desktop layouts](src/styles/phase.css). Draw on warm ivory #fcf9f1 with midnight blue #192942 for type and a little cherry #9c2c39 for the selected data point, marker lines and actions. Secondary text uses #51596a. Keep the paper grain fine enough to read the smallest number on the chart. Dashed lines, text and selected states carry meaning independently of color.

Set Demi in Newsreader italic, with Newsreader roman for page titles and the main reading. DM Sans carries measurements, controls and instructions. Keep units beside the number and preserve the clock time as the forecast cursor moves.

## Interaction

The [14-second introduction](src/lib/introFilm.ts) moves from a game of yarn through the growing garden, a 64 mg example, bedtime and a visit. Draw the forecast with the same caffeine model as Today. Support pause, seeking, skip, replay and immediate entry. Fall back to manual illustrated pages for reduced motion or missing canvas support. A scarf choice persists on entry. Starting with a friend opens setup without sending an invitation.

On a phone, keep Miso and his two main actions above the fold. The four tabs flank a central add button. Keep drink suggestions in the picker. Show the forecast when there is a draft or a drink to explain. Scrubbing the curve or opening a comparison must leave the diary unchanged.

[Miso](src/components/ClubMiso.tsx) can earn one heart each for food, affection and play per day. Keep a text button alongside each direct gesture. At zero hearts he naps until someone looks after him. Keep the garden through gaps. Postcards show the current garden, bowl and scarf with a pose chosen by the sender. Avoid any implicit sharing of the sender’s health or heart count.

Show the rest score only with a reading, including a real zero. An Apple Health file supplies session-only sleep information and replaces the manual morning question during that session. Keep visits and invitations opt-in.

## Checks

Check portrait widths from 320 to 430 points, desktop, text wrapping, keyboard focus, reduced motion and offline startup. Try an empty day, a draft half serving, a logged drink, imported sleep, a skipped morning, a closed day and a signed-out visit. Verify that all of the artwork and fonts are served locally.
