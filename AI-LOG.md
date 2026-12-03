# AI log

## Prompts by Yusuf (Mahoozi)

1. Correcting the planning brief

The prompt: I asked the AI to make a plan to finish SlotCraft, which I described as a "SOEN 228" project, and to follow the rubric.

Its output: A plan with a step to check our work against a grading rubric, and the course listed as SOEN 228.

The changes: I fixed the course name to SOEN 287 and took out the rubric step because we never had a rubric. In its place I used the real requirements from the assignment description. These included a public page with no login and hashed passwords. They also covered dashboard CRUD and making sure each owner only sees their own data. Storage had to be JSON files with no database. Before any work started I went through the plan and made sure every step matched one of these requirements.

The reason: The plan was built on two wrong facts I gave it. A plan aimed at a rubric that doesn't exist would have pulled the work away from what is actually graded.2. Fixing the merge order

2. Fixing the merge order

The prompt: I asked to merge the server pull request for double-booking first, then the UI one.

The output: The review found that the server change alone would make the existing forms fail, because the server would expect a time slot the old pages never sent.

The changes: I didn't merge the server pull request by itself. I put the server change and the UI change on the same branch and ran all the tests on the combined code. I also checked that the request form and the dashboard editor still worked. Once everything passed I merged them together as one pull request (#23).

The reason: Every commit on main has to run and pass the tests. Merging in the planned order would have left main broken between two merges.


3. Hiding which emails have accounts

The prompt: Before the code freeze I asked the AI to run /code-review on all the server code (server.js, lib/, routes/ and the seed script).

The output: It returned 10 findings. One was in our login route. When the email didn't exist the route skipped the bcrypt check and answered right away. A wrong password took much longer because bcrypt is slow on purpose. Someone could time the answers and find out which emails have accounts, even though both cases showed the same error message.

The changes: In routes/auth.js we added a dummy hash. Now the login always runs one bcrypt check, even when the email is unknown:

```js
const DUMMY_HASH = bcrypt.hashSync("no-account-has-this-password", 10);

const hasHash = user !== null && typeof user.passwordHash === "string";
const passwordMatches = bcrypt.compareSync(values.password, hasHash ? user.passwordHash : DUMMY_HASH);
if (!hasHash || !passwordMatches) {
  return res.status(401).json({ errors: ["Email or password is incorrect."] });
}
```

This also fixed a second finding. A user record with no password hash used to crash the login with a 500 error. Now it is treated as a failed login and gets a 401. We added a test that checks an unknown-email login takes at least 20 ms, like a real bcrypt check.

The reason: The same error message alone wasn't enough. The response time still gave the answer away. The dummy password can't log anyone in because no account uses it.


## Prompts by François (Franko)

1. Catching a wrong test

The prompt: I asked for a release check on a fresh copy of the repo before moving the "final" tag.

The output: The double-booking check returned 400 (bad request) instead of the expected 201 then 409, which looked like a bug in the app.

The changes: I didn't assume the app was broken. I looked at what the script actually sent and saw that the date was empty. That meant the server was right to reject it. I had the check run again with the booked slot from the seed data. This time the taken slot got 409 and a free slot got 201. Another business booking the same slot also got 201. I only moved the final tag after this passed.

The reason: A test that fails for the wrong reason says nothing about the app. I needed to know whether the failure was in the code or in the test before tagging the graded version.

2. Choosing hosting that fits the requirements

The prompt: "Where can I host the application now? What about Vercel?"

The output: The AI explained that Vercel runs code without a lasting file system, so our JSON data files would be lost, and suggested Railway with a persistent disk instead. After setup, it pointed out that behind Railway's proxy every visitor looks like the same IP address, so our login rate limit would block everyone together.

The changes: I picked Railway over Vercel and added a persistent volume at /data. Setting DATA_DIR=/data tells the app to save its JSON files there. I redeployed once to make sure the data was still there afterwards. For the rate limit I raised the limit to 1000 on the live site as a short-term fix. The README explains the problem and the proper fix (app.set("trust proxy", 1)). I chose to document it instead of changing security code after the code freeze.

The reason: The assignment requires JSON files with no database, so the host had to keep files between restarts. Changing the code that late was riskier than documenting it honestly.


3. Fixing hidden validation bugs

The prompt: This was also part of the /code-review run, plus a manual check of input types that we asked the AI to do.

The output: It found three problems in lib/validate.js that our tests hadn't caught:
- A customer in Montreal late at night could be refused when picking "today". The server runs on UTC and its date had already moved on.
- Passwords were limited to 72 characters, but bcrypt only reads the first 72 bytes. Accented letters and emoji take 2 to 4 bytes each, so part of a long password could be ignored.
- Sending a number or a list as notes or as the date didn't give an error. It was quietly turned into an empty string and saved.

The changes: The earliest date a customer can pick is now yesterday by the server's clock:

```js
function earliestCustomerDate() {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  ...
}
```

The password check now counts bytes and not only characters:

```js
if (values.password.length <= 72 && Buffer.byteLength(values.password, "utf8") > 72) {
  errors.push("Password is too long. Use fewer accented letters or symbols.");
}
```

Optional fields that aren't text now get a 400 error and are not saved:

```js
function checkIsText(errors, value, label) {
  if (value !== undefined && value !== null && typeof value !== "string") {
    errors.push(`${label} must be text.`);
  }
}
```

We added tests for each one, including a password of 40 "é" characters (80 bytes) that must be refused.

The reason: Server-side validation is only useful if it checks what really arrives and not what the form normally sends. Each of these bugs would only show up with a real customer in another time zone or with someone sending requests outside the browser.

