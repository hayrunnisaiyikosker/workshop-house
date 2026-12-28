# Scope extensions beyond the SRS

The SRS document is unchanged. These differ from it:

- Learners can register themselves (SRS 2.5 does not require this).
- One account can hold several roles. Coordinators always get a learner profile.
- Coordinators invite trainers with a one-time link (72 hours); the same link resets passwords.
- Profile photographs are stored in the database. Trainer photos are public; others are private.

## Going live
1. `npm run migrate`
2. `npm run account -- coordinator you@example.com "Your Name"` and open the link (set `APP_URL` to the site address).
3. `npm run account -- disable-demo`
4. Never run `npm run seed` against live data: it deletes everything. `npm run seed:catalog` only adds samples.
