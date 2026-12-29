# Narration, 3 minute version

21 lines, 427 words. Read at a calm pace, with a short pause at each change of picture, it comes to about 3 minutes. One press of `→` per line. The same words are on screen, so you can also record it silent.

If you want a line before you start: "Hi, I'm Pranav. This is a small prototype I built. Every firm and figure in it is fictional."

## The setting

1. On the left is the issuer of a tokenised fund. It keeps the register of who may hold the token, and the custody file.
2. On the right are two lending venues, on two different chains. Each one has its own policy on who it lends to.
3. Each file becomes a fingerprint, one number that changes if anything inside changes. Only the fingerprints cross the glass.

## 01 Pledge

4. Case 1. A fund offers five million tokens at Harbour Markets. The custody file locks them, so it moves to version 2.
5. The proof is tied to exact versions: the register, the custody file and Harbour’s policy, as they are right now.
6. The holder’s details go in privately. Only nine values are public, and the contract supplies those itself.
7. One circuit runs five checks: live pass, right type, real units, not pledged elsewhere, and a lender who can take the token.
8. The venue’s contract verifies the proof on chain. In the same transaction, it lends 4.75 million dollars.
9. This is all the venue gets. Who the holder is, its type and its country never cross the glass.

## 02 Second chain

10. Case 2. The same fund goes to a second venue, on another chain. Same register, but a different policy, so it needs a new proof.
11. It holds there too. And the first proof would be useless here, because each one fits one venue and one loan.

## 03 Default

12. Case 3. A month later, the first loan hasn’t been repaid. This is the moment a permissioned token can get stuck.
13. Here it doesn’t. The lender showed it could receive the token before the loan opened, so it takes delivery straight away.

## 04 Lapsed pass

14. Case 4. Another fund wants to borrow. Its units are fine, but its pass ran out on 31 March.
15. The circuit stops at this one line of code. No proof can exist, so nothing is sent, not even a failed transaction.

## 05 Pledged twice

16. Case 5. The first fund offers units that are already pledged on the other chain. The custody file won’t lock them twice.
17. The lock names one pledge, and this proof is for another. It’s caught, even though the two venues never talk to each other.

## 06 No exit

18. Case 6. Everything is fine except the lender: it has no pass. Better to find out now than after a default.

## Replay

19. An auditor takes each proof back out of its transaction, rebuilds the public values from the chain, and verifies it again.
20. Both hold, on two chains, and nobody had to open the register.

## Close

21. The issuer keeps the register, the venue keeps the decision, and each pledge brings its own evidence.
