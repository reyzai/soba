import { InputEvent } from 'happy-dom';

// Happy-dom has no target ranges, and Lexical reads that as an old browser: it then waits for the browser to change the
// page. With them, Lexical takes each key itself, as in a real browser. Lexical looks once, when its code loads, so
// this file comes before the code of the board.
Object.defineProperty(InputEvent.prototype, 'getTargetRanges', { value: () => [] });
