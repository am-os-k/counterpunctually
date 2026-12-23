// MIDI keyboards, through the browser. Not available in Safari.

let access;
let input;

export const midiSupported = () => Boolean(navigator.requestMIDIAccess);

// Asks the browser for permission. onChange runs when a device is plugged in or out.
export async function connectMidi(onChange) {
  access = await navigator.requestMIDIAccess();
  access.onstatechange = onChange;
}

export const midiInputs = () => [...access.inputs.values()].filter((i) => i.state !== 'disconnected');

// Which device to start with: the last one used, then an Osmose, then any other keyboard.
// "USB MIDI Interface" is how a foot controller on a plain MIDI cable shows up, so it is
// never picked by itself. It can still be chosen in the list.
export function pickInput(inputs, lastName) {
  return inputs.find((i) => i.name === lastName)
    ?? inputs.find((i) => /osmose/i.test(i.name))
    ?? inputs.find((i) => !/usb midi interface/i.test(i.name));
}

// Listens to one device only. onNote gets the key number, 60 = middle C.
export function listenTo(device, onNote) {
  if (input) input.onmidimessage = null;
  input = device;
  if (!input) return;
  input.onmidimessage = ({ data }) => {
    const isNoteOn = (data[0] & 0xf0) === 0x90 && data[2] > 0; // on any channel, for MPE keyboards
    if (isNoteOn) onNote(data[1]);
  };
}
