# Demi

Today answers one question first. What does Miso need? Put one care action beside **Share Miso**. Keep the cat, bowl and yarn directly interactive. Sleep and caffeine can change his expression. Caring for him never requires logging a drink, reporting good sleep or joining a group.

## Art direction

Demi hints at a demitasse and the half-life behind the forecast. The wordmark carries a red [cat seal](src/components/Emblem.tsx). The two views from Miso’s veranda share the same composition, with [sunlight](public/shore.webp) and [moonlight](public/moonrise.webp) on the waves. Tap the sun or moon to change the light for this visit. The postcard takes the same light, while the diary keeps its own clock.

The [drink illustrations](src/art/press) are local. Miso, his patterned scarf and the garden are pen strokes defined in [catArt.ts](src/lib/catArt.ts) and [garden.ts](src/lib/garden.ts).

[catMotion.ts](src/lib/catMotion.ts) positions the same joints for the live SVG, the canvas intro and printed cards. Keep the paws on the ground as the head turns. Let the pupils move first and the loose scarf settle last. Stop the animation when hidden or outside the viewport. With Reduce Motion on, a gesture changes the pose directly. A postcard always uses a still pose chosen by the sender.

Use [the shared palette and layout](src/styles/shore.css). Set type in indigo #122c49 on ivory #faf7ef. Reserve vermilion #ae322a for the seal, hearts, add button and selected points. Secondary text uses #505e70. The forecast echoes the waves in a repeating pattern below the line. Dashed lines, text and selected states carry meaning independently of color.

Set Demi, page titles and the main reading in Newsreader. DM Sans carries measurements, controls and instructions. Keep units beside the number and preserve the clock time as the forecast cursor moves.

## Interaction

The [14-second introduction](src/lib/introFilm.ts) moves from a game of yarn through the growing garden, a 64 mg example, bedtime and a visit. Draw the forecast with the same caffeine model as Today. Support pause, seeking, skip, replay and immediate entry. Fall back to manual illustrated pages for reduced motion or missing canvas support. A scarf choice persists on entry. Starting with a friend opens setup without sending an invitation.

The four tabs flank **Log drink**. Keep suggestions in the picker and place time controls behind **Now**. Today shows Miso, one care action, sharing and the current bedtime estimate. Tap the estimate to expand its forecast. Any warning about the daily limit or bedtime target stays visible when collapsed. The Sleep row opens morning ratings or lets you import a file. Scrubbing a curve or opening a comparison must leave the diary unchanged.

[Things](https://culturedcode.com/things/features/) informed the single add action. [Oura](https://support.ouraring.com/hc/en-us/articles/360058599753-How-to-Use-the-Oura-App) informed the division between the immediate reading on Today and the details in Science. For Demi, keep Miso’s care independent of both.

A reaction replaces the chapter text briefly so that care controls stay still. Undo focuses the log heading without revealing a new row. A visible outline marks the log for keyboard users. Check a quick Edit immediately after Undo, including on desktop.

For tea visits, check the gift at 320 px with Reduce Motion first. Position its resting shape inside the SVG so the exported portrait matches. Then replay two gifts together with motion on. Check the last line after scrolling to the actual bottom of the viewport.

[Miso](src/components/ClubMiso.tsx) can earn one heart each for food, affection and play per day. Keep a text button alongside each direct gesture. At zero hearts he naps until someone looks after him. Keep the garden through gaps. Postcards show the current garden, bowl and scarf with a pose chosen by the sender. Avoid any implicit sharing of the sender’s health or heart count.

Show the rest score only with a reading, including a real zero. An Apple Health file supplies session-only sleep information and replaces the manual morning question during that session. Keep visits and invitations opt-in.

## Checks

Check portrait widths from 320 to 430 points, desktop, text wrapping, keyboard focus, reduced motion and offline startup. Try an empty day, a draft half serving, a logged drink, imported sleep, a skipped morning, a closed day and a signed-out visit. Verify that all of the artwork and fonts are served locally.
