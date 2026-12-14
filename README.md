# FilmVault: Movie Ticketing System

FilmVault is a web-based movie ticketing system for three cinema branches in Taguig City. Customers can browse movies, pick showtimes and seats, and pay for tickets online. Branch administrators manage movies, schedules, seats and bookings for their own branch.

Built for **Software Engineering 2**, BSCS 4-2, Polytechnic University of the Philippines (College of Computer and Information Sciences).

**Live demo:** https://filmvault-2pbe.onrender.com
(The free server sleeps when unused, so the first load can take up to a minute.)

---

## Table of Contents

1. [Overview](#overview)
2. [Features](#features)
3. [Scope and Limitations](#scope-and-limitations)
4. [Tech Stack](#tech-stack)
5. [Deployment](#deployment)
6. [Members](#members)

---

## Overview

Buying a movie ticket at the counter means queues, especially on weekends and holidays. Some online booking platforms are confusing, look outdated, make it hard to apply discounts, or allow two people to take the same seat. FilmVault addresses these problems.

**Branches covered:** Vista Mall Taguig, Market! Market!, Venice McKinley.

**Users**

| Role | What they do |
|---|---|
| Customer | Creates an account, browses movies, books seats, pays, and keeps e-tickets with QR codes |
| Administrator | Manages the movies, showtimes, seats and bookings of one assigned branch, and verifies tickets |

**Objectives**

1. Let customers browse and filter current and upcoming movies and book without queuing.
2. Prevent double booking with a 10-minute seat hold and a limit of 8 seats per booking.
3. Compute prices on the server, apply the 20% Senior/PWD discount, and give every booking a unique reference code.
4. Give each branch admin tools limited to their own branch.
5. Let admins cancel bookings and release seats in emergencies.

---

## Features

### Customer

- Sign up with email verification code, log in with email and password or Google, reset a forgotten password by email code
- Browse now-showing and upcoming movies, search by title, view details, cast and trailer
- Choose a cinema branch, date and showtime
- Seat map with live availability, 1 to 8 seats per booking
- Seats held for 10 minutes during checkout
- Ticket types: Regular, Senior Citizen (20% off), PWD (20% off), each discounted seat needs an ID photo
- Taguig senior free-ticket rule (1:00 PM, Monday and Tuesday, Cinemas 1 and 2)
- Add snacks, then pay through Xendit
- E-ticket with QR code, downloadable as PDF, and emailed after booking
- My Tickets page with active and past reservations
- Profile page with photo upload, log out confirmation

### Administrator

- Branch-based admin login
- Dashboard: total bookings, revenue, active shows, total users
- Movie Management: add, edit and delete movies added by the branch
- Schedule Management: add, reschedule and delete showtimes (no overlapping showtimes in the same cinema), customers are emailed when a showtime changes
- Seat Selection Management: view the seat map, block and release seats
- List of Bookings: search and filter, view submitted ID photos, cancel a booking and release its seats
- Ticket Verification: scan a QR code with the camera or upload the e-ticket to check if it is valid

---

## Scope and Limitations

### Scope

- Three cinema branches in Taguig City
- Customer registration, login, movie browsing, showtime and seat selection, checkout, e-tickets, booking history
- Up to 8 tickets per transaction with a 10-minute seat hold
- Senior citizen and PWD discounts with ID upload, and the Taguig senior free-ticket rule
- Online payment through Xendit (test mode)
- Digital tickets with QR codes, delivered by email and in the app
- Branch administrators for movies, schedules, seats, bookings and ticket verification
- Emergency rescheduling or cancellation with email notifications

### Limitations

- Covers the three Taguig branches only
- Customers cannot cancel, reschedule or request refunds after paying. Only admins can cancel a booking
- Payments run in Xendit **test mode** (no real money). Payment status is checked by the app, not by a webhook
- Senior/PWD IDs and Taguig residency are checked by staff at the cinema counter, not by the software
- Fixed seating layouts. No VIP or premium seating or special formats such as IMAX or 4DX
- No general promos, vouchers or loyalty rewards
- No super-admin role and no dedicated mobile app
- Notifications are by email only
- The free hosting plan sleeps after 15 minutes of no use, so the first request can be slow

---

## Tech Stack

| Layer | Technology |
|---|---|
| Languages | JavaScript, HTML, CSS, SQL |
| Frontend | React.js with Vite, React Router, Lucide icons, Motion |
| Backend | Node.js, Express.js, bcryptjs, JSON Web Token, Multer |
| Database | MySQL (local), TiDB Cloud (hosted, MySQL-compatible) |
| Payments | Xendit (hosted payment page, test mode) |
| Email and QR | Nodemailer with SMTP (Brevo relay online), QR Code library |
| Authentication | JWT login, email OTP verification, Google Sign-In |
| Image storage | Cloudinary (profile photos, posters, private ID photos) |
| Hosting | Render (Static Site for the frontend, Web Service for the backend) |
| Design | Figma |
| Version control | Git and GitHub (feature branches and pull requests) |

---

## Deployment

| Part | Host |
|---|---|
| Frontend | Render Static Site (build command `npm install && npm run build`, publish directory `dist`) |
| Backend | Render Web Service |
| Database | TiDB Cloud |
| Email | Brevo SMTP relay (Render blocks the usual SMTP ports) |

Secrets such as database passwords and API keys are stored in the hosting service settings, not in the repository.

---

## Members

**Group:** Group 4, BSCS 4-2

**Instructor:** Shena M. Tuason

| Member | Role                      | 
| ------ | ------------------------- |
| Julliane Triselle Bernabe | Frontend Lead & Project Manager             |
| Joanne Aldover | Frontend Developer        | 
| Chrisma Charis Dela Cruz | Frontend Developer        | 
| Trisha Mae Esperon | Frontend Developer        | 
| Patrick Angelo Sanoy | Frontend Developer        | 
| Ralph Wendel Fortus | Backend Lead              |
| Nicko Adrian Baptista | Backend Developer         |
| Jennifer Lumabi | Backend Developer         |
| Elizabeth Flororita | Database Lead        |
| Sherinne Deziree Punzalan | Database Developer        |
| Ariane Joy Delos Reyes | QA and Documentation Lead |
| Gabriel Bolante | QA and Documentation      | 

---

