---
name: yaad
description: Use when the user wants to place, schedule, preview, list or cancel a one-way reminder phone call, especially in Hindi, Gujarati or English (appointment, fee, GST, ITR, payment due or "call me" reminders). Explains Yaad's tools and the rules a reminder call must follow.
---

# Yaad: reminder calls

Yaad places one-way voice calls that speak a short reminder in English (`en`), Hindi (`hi`) or Gujarati (`gu`). The person who picks up hears an opening line saying it is an automated reminder call, then the message twice. Nobody can reply on the call.

## Tools

| Tool | Use it to |
|---|---|
| `preview_message` | Show the exact words a call would speak, and check them. Calls no one. |
| `call_now` | Ring a number right away. |
| `schedule_call` | Ring a number later. Times without a zone are India time (IST). |
| `list_calls` | See scheduled and past calls and how each went. |
| `cancel_call` | Cancel a call that is still scheduled. |

## How to work

1. Write the message in the language the listener speaks, in plain, short sentences (under 500 characters, about 30 seconds). Put dates and amounts the way people say them: "20 December", "₹1,500".
2. Run `preview_message` first and show the user the exact words.
3. Before `call_now` or `schedule_call`, confirm the number, the language and the wording with the user. A real call rings a real phone and costs money. If a tool reply says TEST MODE, no real call was placed; say so.
4. After calling, offer `list_calls` to check whether it was answered. An unanswered call is retried once, 10 minutes later.

## Rules the server enforces (explain them if a call is refused)

- **Service calls only.** Offers, discounts, sales or "new batch" talk turn a reminder into a promotional call, which Indian rules (TRAI TCCCPR) treat differently, so the server blocks that wording. Rewrite without it.
- **Calling hours.** Calls go out Monday to Saturday, 9 AM to 9 PM IST by default. Outside that, schedule for the next allowed time.
- **Allowed numbers.** With a real phone provider, only numbers on the `YAAD_ALLOWED_NUMBERS` list can be called. This version is for calling yourself or test numbers. Calling customers in India needs DLT registration and a registered sender first.
- Numbers use the +91 format; a 10-digit Indian mobile is accepted and converted.

## Examples

- "Call me at 6 PM in Gujarati to remind me to pay the electricity bill."
- "Schedule Hindi reminder calls for tomorrow 10:30 AM: your GST return is due on 20 December."
- "Did yesterday's reminder calls get answered?"
