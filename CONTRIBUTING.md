# Contributing

Thank you for helping. The best contributions are pages where gotghosted is wrong.

## A wrong verdict

Open an issue with the address, the verdict you got, the one you expected and the output of `npx github:aijacob/gotghosted <address> --json`. If the page is private, a small copy that shows the same thing is perfect.

## A service without a name

Hosts that nobody has named show up as they are. To name one, add a line to the list in `src/services.js`:

```text
Name|what it is for|host endings, separated by spaces
```

## Working on the code

There are no dependencies to install. You need Node 20 or newer and Chrome.

```bash
npm run test:quick   # the judging, in a second
npm test             # the demo shop and all attacks in a real browser, about 9 minutes
npm run demo         # the shop, by hand
```

Every kind of damage has a service in the demo shop, and `ANSWERS` in `demo/server.js` is the answer key. A new kind of damage needs a new service there. A new trick that a page could play on us belongs in `fixtures/hostile.js`.

As root, for example in a container, Chrome needs `GOTGHOSTED_NO_SANDBOX=1` for the tests.
