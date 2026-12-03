# Training and policy acceptance

The Training page (`/training`) holds the trainings the company asks everyone to take, the policies everyone has to read and accept, and who has done both. The Act expects people who handle personal data to know their duties, and an auditor will ask who was trained, who accepted which policy, and when.

A training names what it teaches. It either links the company's own video or document, which a person opens and then marks done here, or it has a course of its own, slides and questions taken on a public link (see [Courses and the public link](#courses-and-the-public-link)).

## Trainings

| Field           | What it holds                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name            | Unique, ignoring capitals.                                                                                                                              |
| What it teaches | A line or two.                                                                                                                                          |
| Link            | One optional link to the company's own material. Only `http` and `https`.                                                                               |
| Every year      | Whether it is taken again each year. A completion then lapses after 365 days, and the training shows as due again for the month before.                 |
| Archived        | A training that is no longer asked for is archived, not deleted, so who took it stays on record. It leaves everyone's list and can be asked for again.  |
| Completion      | That one person has taken one training, and the day. Taking it again moves the day. A person who has left keeps their completions but no longer counts. |

A company with no trainings is offered one suggested training, DPDP Act awareness. It says what is taught and carries no link. It can be changed or archived like any other.

### Where a person stands

| Status | Meaning                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------- |
| To do  | Never taken, or a yearly training that has lapsed.                                                |
| Done   | Taken, and still current.                                                                         |
| Renew  | A yearly training that lapses within 30 days. It still counts as done, and is shown as due again. |

A training never taken is due 30 days after the person was added, or after the training was added if that is later. It is late once that day has passed.

## Policy acceptance

Each approved policy that is not archived can be read and accepted by every person. Accepting records the person and the day. When a policy is approved again, earlier acceptances show as "accept again", and the person has to accept the new version. Only a person can accept for themselves; an admin cannot accept on someone's behalf.

## The page

| Tab         | Who sees it         | What it shows                                                                                                                                                                                                                 |
| ----------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| My training | Everyone            | Each training in use with where you stand: a tick and the day once done, the day it is due or late, and, for a yearly one, when it lapses. **Open** goes to the link and **Mark as done** records it. **Undo** takes it back. |
| Policies    | Everyone            | Each approved policy with a status of to accept, accepted or accept again, and **Read** and **Accept**.                                                                                                                       |
| Team        | Admins and auditors | A search and one page of people, each with training and policy progress and a status. Above it: how many people have done all the training, and accepted every policy. A name opens the person's page.                        |
| Trainings   | Admins              | The trainings in use and archived, how many people have taken each, and buttons to add, change and archive.                                                                                                                   |

Everyone with a login takes their own training. A person who is not yet on the People list sees nothing to do and cannot record anything. Auditors can read but not record.

## A person's page

Admins open a person from the People list (`/settings/people/:id`). It has three tabs: their details, their training, and the policies they have accepted. On the training tab an admin can record or take back a completion for them. There is also a link to their open work.

## Reminders

A training that is to do, or due again, is work for the person who has to take it. It appears in My work on its own tab, on the Dashboard, and, once it is due within 3 days or late, in the daily [notices](notifications.md). Policy acceptance does not make work or notices.

## Activity

Adding, changing, archiving and bringing back a training, recording or taking back a completion, and accepting a policy are written to the [activity log](activity-log.md). A completion names the person it is for.

## Courses and the public link

A training can have a course: slides people look through and questions they answer, taken on a link that needs no sign-in. An admin opens it from the **Course** button on a training in the Trainings tab (`/training/:id`). Auditors can read it.

| Tab       | What it holds                                                                                                                                      |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set-up    | The public link with its switch, what people are told before they start, and the pass mark.                                                        |
| Slides    | The slide images in the order people see them. Add, move earlier or later, remove.                                                                 |
| Questions | The questions asked after the last slide. Add, change, move, remove.                                                                               |
| Results   | Everyone who opened the link, with a search by email and tabs for everyone, passed, not passed and still going. **Answers** opens one run in full. |

**Slides** are images: PNG, JPG or WEBP, up to 5 MB each, at most 100. They are added after the last slide in file name order, so `Slide2` comes before `Slide10`. In PowerPoint, File, Export, PNG, All slides makes them. The contents are checked, not just the name. Slides are kept in the same file storage as proof, so they need it set up.

**Questions** have a question, two to six answers and exactly one right answer. Changing or removing a question does not change what was recorded for people who already answered it.

**The pass mark** is the share of the questions that must be right, 80% unless changed. It is worked out without rounding, so 2 of 3 does not pass a mark of 67%.

### The link

The link is `/<language>/learn/<organisation>/<secret>`. The secret is made the first time the link is turned on and kept, so turning it off and on again gives the same address. **Make a new link** replaces the secret and the old address stops working at once.

The link works only while it is on and the training is in use. A wrong secret, a link that is off, an archived training and a closed organisation all give the same "not working" page, so the link cannot be used to find out what exists. A course with no slides or no questions says it is not ready and does not ask for an email.

The email is not checked. Anyone with the link can type any address, so share it only inside the company, and make a new link if it gets out.

### What a person sees

1. **The first page.** What the training is, the text the admin wrote about why it matters, how many slides and questions there are, the pass mark, and an email, which is required. The last email used on the device is filled in.
2. **The slides.** One at a time, turned with Previous and Next or the left and right arrow keys. A bar along the top shows how far through they are and goes green at 100%. Slides not yet reached cannot be jumped to.
3. **The questions.** They open on the last slide, with **Continue to the questions**. The API refuses them until every slide has been seen, and never sends the right answers. Sending is possible once every question is answered.
4. **The result.** The score and whether it passed. A try that falls short shows the score and the pass mark, and offers the questions again or the slides again.

An email has one run, kept against it in lower case, so Results shows one row per person. Coming back with the same email picks up the run that was not finished. After a try that fell short, the same email can try again: the same run is opened again with its answers cleared, and the slides already seen are kept, so it goes straight to the questions. Results then shows the latest try, and the activity log keeps the score of each one. Once an email has passed, it cannot start again.

### What passing does

Passing a course marks the training done for the person whose email is on the People list and who has not left, with the day, as **Mark as done** does. An email that is not on the list is recorded in Results and marks nothing. A try that falls short marks nothing.

### Activity

Changing the course (words, pass mark, slides, questions), and turning the link on or off or replacing it, are written to the [activity log](activity-log.md). So is each try that is sent, as passed or not passed, naming the email and the score. Starting a run and each slide seen are not logged.

## API

| Route                                         | Who              | What it does                                                                                                     |
| --------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `GET /v1/trainings`                           | Everyone         | Every training with how many people have taken it.                                                               |
| `GET /v1/trainings/mine`                      | Everyone         | The trainings in use with where the signed-in person stands.                                                     |
| `GET /v1/trainings/of/:personId`              | Admins, auditors | The same for one person.                                                                                         |
| `GET /v1/trainings/team`                      | Admins, auditors | One page of people with how far each has got. `q`, `page`, `limit`.                                              |
| `POST /v1/trainings`                          | Admins           | Adds a training.                                                                                                 |
| `POST /v1/trainings/starters`                 | Admins           | Adds the suggested training if the company does not have it yet.                                                 |
| `PATCH /v1/trainings/:id`                     | Admins           | Changes a training that is in use.                                                                               |
| `POST /v1/trainings/:id/archive`              | Admins           | Stops asking for a training. `restore` asks for it again.                                                        |
| `POST /v1/trainings/:id/complete`             | Admins, members  | Records that you took it. An admin can send `personId` for someone.                                              |
| `DELETE /v1/trainings/:id/complete`           | Admins, members  | Takes it back. An admin can send `personId` for someone.                                                         |
| `GET /v1/trainings/:id/course`                | Admins, auditors | The course: words, slides, questions and link.                                                                   |
| `PUT /v1/trainings/:id/course`                | Admins           | Changes what people are told first and the pass mark.                                                            |
| `PUT /v1/trainings/:id/course/share`          | Admins           | Turns the public link on or off.                                                                                 |
| `POST /v1/trainings/:id/course/share/replace` | Admins           | Replaces the secret, so the old link stops working.                                                              |
| `POST /v1/trainings/:id/course/slides`        | Admins           | Adds slide images (form field `files`), in file name order.                                                      |
| `PUT /v1/trainings/:id/course/slides/order`   | Admins           | Puts the slides in the order of the ids sent.                                                                    |
| `DELETE /v1/trainings/:id/course/slides/:id`  | Admins           | Removes a slide.                                                                                                 |
| `POST /v1/trainings/:id/course/questions`     | Admins           | Adds a question. `PUT .../questions/:id` changes it, `DELETE` removes it, `PUT .../questions/order` orders them. |
| `GET /v1/trainings/:id/course/attempts`       | Admins, auditors | One page of runs. `q`, `filter`, `page`, `limit`.                                                                |
| `GET /v1/trainings/:id/course/attempts/:id`   | Admins, auditors | One run with every answer.                                                                                       |
| `GET /v1/public/training/:org/:secret`        | No sign-in       | What the course is about.                                                                                        |
| `POST /v1/public/training/:org/:secret/start` | No sign-in       | Starts a run for an email, or picks up the one left unfinished.                                                  |
| `GET /v1/public/training/:org/:secret/slides` | No sign-in       | Short-lived addresses of the slide images, in order.                                                             |
| `PUT .../attempts/:id/progress`               | No sign-in       | Notes how many slides have been seen. It only goes up.                                                           |
| `GET .../attempts/:id/questions`              | No sign-in       | The questions, without answers, once every slide has been seen.                                                  |
| `POST .../attempts/:id/submit`                | No sign-in       | Sends the answers and returns the result.                                                                        |
| `GET /v1/policy-acceptance/mine`              | Everyone         | The approved policies with where the signed-in person stands.                                                    |
| `GET /v1/policy-acceptance/of/:personId`      | Admins, auditors | The same for one person.                                                                                         |
| `GET /v1/policy-acceptance/team`              | Admins, auditors | One page of people with how many policies each has accepted.                                                     |
| `POST /v1/policy-acceptance/:policyId/accept` | Admins, members  | Accepts an approved policy as yourself.                                                                          |
| `GET /v1/people/:id`                          | Admins           | One person.                                                                                                      |

## Not built

- Reminders for policies that are waiting to be accepted.
- Recording a completion for someone from the Team tab. It is on the person's page.
