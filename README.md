# usage-rings

A Claude Code plugin that shows your 5-hour and weekly usage limits above the prompt box.

![The usage frame in VS Code: the 5h ring at 34%, resets in 46m, and the Week ring at 5%, resets in 6d 19h](docs/preview.png)

- **Two rings**, `5h` on the left and `Week` on the right, with the percentage used in the middle.
- **Time to reset** next to each ring, updated every minute.
- **Warnings**: `Running low` from 80% and `Limit reached` from 100%.
- **Details**: press `5h` or `Week` to run `/usage`. The result is printed in the chat.

The terminal cannot draw rings, so there the percentage is shown in the button, for example `5h 38%`.

## Requirements

- Claude Code with a subscription. Usage limits are not reported for API keys.
- For the rings in VS Code, a recent version. They show in 1.151 but not in 1.96, where only the buttons and reset times appear.

Developed with Claude Code 2.1.357.

## Install

```sh
claude plugin marketplace add CongDT197/usage-rings
claude plugin install usage-rings@usage-plugin
```

Start a new session, or run `/reload-plugins` in an open one.

To remove it:

```sh
claude plugin uninstall usage-rings@usage-plugin
```

## Good to know

- `No reading yet` means Claude Code has no current figure. Send a message and it fills in after the reply.
- If Claude is working when you press a button, `/usage` runs once it finishes.
- The percentage is white, so it is hard to read on a light theme.
- Other plugins that draw above the prompt share the same frame.

The plugin reads the usage figures Claude Code already has. It makes no network requests of its own and does not read your credentials.

## Development

The code is in `hooks/register.tsx`.

```sh
claude plugin test .
claude plugin validate .
```

## License

[MIT](LICENSE)
