# Demo script: 150 seconds

All data is fictional. Use the same HTTPS address on both phones.

## Prepare

1. On both phones, open the address online and wait for **Offline ready**.
2. Phone A: **Exercise setup and this phone** → *Phone A · Empty field register* → **Set up** → **Clear and set up**.
3. Phone B: the same, with *Phone B · Load exercise*.
4. On Phone B, open the camera once so the permission prompt is out of the way.
5. Turn on airplane mode on both. The header should read **No network**.

## Record

| Time | Phone | Do | Point out |
|---|---|---|---|
| 0–15 s | Both | Show both home screens | Feni exercise, both phones offline |
| 15–40 s | A | **New request** → Feni Shelter A, 500 people, 500 food, 1000 water, 50 kits, Critical → **Save on this phone** | "Saved locally" appears after the write finishes |
| 40–54 s | A | Close the browser and reopen it | RM-001 is still there, with no network |
| 54–78 s | A, B | A: open RM-001 → **Share request** → **Show full screen**. B: **Scan QR** → **Open camera** → **Import request** | Check the details, then import |
| 78–90 s | B | **Scan another**, same code → **Import request** | "Already on this phone". Demand has not changed |
| 90–111 s | B | **Coordinator** → **Simulate sync** → choose **RM-001** → **Confirm overlap** | Two reports of one need. A person decides |
| 111–140 s | B | Show the plan, set Food packets to 800, **Update stock** | See the figures below |
| 140–150 s | B | Close | Sync is simulated. No server, no dispatch |

| Food stock | Shelter A | Shelter B | Shelter C | Short |
|---:|---:|---:|---:|---:|
| 600 | 300 | 180 | 120 | 400 |
| 800 | 400 | 240 | 160 | 200 |

With stock of 1,200 water and 60 kits, the shortages are 800 bottles and 40 kits. The total is 3 shelters
and 1,000 reported people.

## If something goes wrong

- **The camera will not read the code.** Raise Phone A's brightness and fill the frame. Otherwise use
  **Choose QR image** with a photo or screenshot, say so in the recording, and leave the live camera check
  open in [QA.md](QA.md).
- **Start again.** Exercise setup → **Reset**. Only the exercise is cleared.
- Keep a backup recording.
