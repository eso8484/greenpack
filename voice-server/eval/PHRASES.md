# Recording shoppers for the evaluation

The aim is to learn how well each listener understands people asking for food
the way they really would. That takes real speakers: two or three people for
each of Hausa, Yorùbá, Igbo and Pidgin (and Nigerian English), with about 15
short recordings each.

## Before you start

- Ask each speaker's permission, and tell them their recordings are only for
  testing the shop's voice feature and will be deleted afterwards.
- Record on a phone in a normal room, with the voice-notes or voice-memo app,
  holding the phone where you would to send a voice note. Some background
  noise is fine; that is what the shop will hear.
- Each recording: one request, 3 to 20 seconds.

## What to say

These are ideas, not scripts. Read one, then **say it the way you would in your
own language**, in your own words. Don't translate word for word; local food
names (garri, ororo, elubo, ogbono, Indomie…) are welcome.

1. We are four at home, two adults and two children. Which box should I buy?
2. I'm a student living alone. I need food for one month.
3. I want rice, beans, palm oil and garri.
4. Please add two more bags of rice, and take out the spaghetti.
5. My budget is fifty thousand naira. What can I get?
6. We are nine people in the house. Give me the biggest box.
7. I don't eat beans. Remove the beans, please.
8. I want a birthday gift box for my mother.
9. Do you have groundnut oil? Add one big bottle.
10. Send it to Kubwa, Abuja, tomorrow if possible.
11. How much is the family box?
12. Add eggs, a whole crate, and two tins of milk.
13. I need tomato paste, seasoning cubes and salt.
14. Change the yam flour to semovita.
15. Thank you. That is all.

## Saving the files

Put each speaker's recordings in the folder for their language, and next to
each recording a text file with **exactly what they said**, typed by them (or
by someone who speaks the language) in that language's spelling:

```
eval/recordings/
  ha/   amina-01.m4a   amina-01.txt
        amina-02.m4a   amina-02.txt
  yo/   tunde-01.m4a   tunde-01.txt
  ig/   ngozi-01.m4a   ngozi-01.txt
  en/   chidi-01.m4a   chidi-01.txt      (English or Pidgin)
```

Optionally, add `amina-01.en.txt` with what the request means in English; the
evaluation will then show it beside the machine's translation.

The text file matters most: the scores compare the machine's words with
these. If a word is spelled two ways, write it the way the speaker would.

`eval/recordings/` is ignored by git, so the voices are never committed.
Copy the folder to the GPU box (for example with `scp -r`), run the
evaluation, and delete the recordings from both places when you are done.
