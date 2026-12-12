//! LiteSVM tests for the devnet build of the proof-of-depth escrow: PASS releases to the provider, FAIL refunds the
//! issuer, settlement is one-shot, only the named evaluator can settle and only after the window, expiry refunds after
//! the deadline, token accounts are checked, and the faucet mints.

#[macro_use]
mod common;
use common::*;

#[test]
fn pass_releases_payment_to_provider_once() {
    let mut e = setup();
    let t = terms(&e, 1);
    let issuer = e.issuer.insecure_clone();
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    assert_eq!(balance(&e.svm, &pdas(&e, 1).1), 250_000_000);
    assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 750_000_000);

    let ev = e.evaluator.insecure_clone();
    // too early: the measurement window is still open
    expect_err(tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &ev), pod::error::WINDOW_OPEN);

    warp_to(&mut e.svm, t.end + 60);
    // a stranger cannot settle
    let stranger = Keypair::new();
    e.svm.airdrop(&stranger.pubkey(), 1_000_000_000).unwrap();
    expect_err(tx!(e, settle_ix(&e, 1, &stranger.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &stranger), pod::error::WRONG_EVALUATOR);
    // paying into an account the provider does not own is refused
    expect_err(tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_PASS, &e.issuer_ta.pubkey()), &ev), pod::error::WRONG_TOKEN_ACCOUNT);

    tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &ev).unwrap();
    assert_eq!(balance(&e.svm, &e.provider_ta.pubkey()), 250_000_000);
    assert!(e.svm.get_account(&pdas(&e, 1).1).map(|a| a.lamports == 0).unwrap_or(true), "vault closed");
    assert_eq!(agreement_byte(&e, 1, pod::agreement::STATE), pod::STATE_RELEASED);
    assert_eq!(agreement_byte(&e, 1, pod::agreement::OUTCOME), pod::OUTCOME_PASS);
    assert_eq!(e.svm.get_account(&pdas(&e, 1).0).unwrap().data[pod::agreement::EVIDENCE_HASH], 0xEE);

    // one-shot
    e.svm.expire_blockhash();
    expect_err(tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_FAIL, &e.provider_ta.pubkey()), &ev), pod::error::NOT_FUNDED);
}

#[test]
fn fail_and_inconclusive_refund_the_issuer() {
    for (id, outcome) in [(2u64, pod::OUTCOME_FAIL), (3u64, pod::OUTCOME_INCONCLUSIVE)] {
        let mut e = setup();
        let t = terms(&e, id);
        let issuer = e.issuer.insecure_clone();
        tx!(e, create_ix(&e, &t), &issuer).unwrap();
        warp_to(&mut e.svm, t.end + 1);
        let ev = e.evaluator.insecure_clone();
        tx!(e, settle_ix(&e, id, &ev.pubkey(), outcome, &e.provider_ta.pubkey()), &ev).unwrap();
        assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 1_000_000_000);
        assert_eq!(balance(&e.svm, &e.provider_ta.pubkey()), 0);
        assert_eq!(agreement_byte(&e, id, pod::agreement::STATE), pod::STATE_REFUNDED);
        assert_eq!(agreement_byte(&e, id, pod::agreement::OUTCOME), outcome);
    }
}

#[test]
fn unsettled_agreement_expires_to_the_issuer() {
    let mut e = setup();
    let t = terms(&e, 4);
    let issuer = e.issuer.insecure_clone();
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    let anyone = Keypair::new();
    e.svm.airdrop(&anyone.pubkey(), 1_000_000_000).unwrap();
    warp_to(&mut e.svm, t.end + 10);
    expect_err(tx!(e, expire_ix(&e, 4, &anyone.pubkey()), &anyone), pod::error::NOT_EXPIRED);
    warp_to(&mut e.svm, t.deadline + 1);
    // the evaluator is now too late
    let ev = e.evaluator.insecure_clone();
    expect_err(tx!(e, settle_ix(&e, 4, &ev.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &ev), pod::error::PAST_DEADLINE);
    tx!(e, expire_ix(&e, 4, &anyone.pubkey()), &anyone).unwrap();
    assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 1_000_000_000);
    assert_eq!(agreement_byte(&e, 4, pod::agreement::OUTCOME), pod::OUTCOME_EXPIRED);
}

#[test]
fn bad_terms_and_duplicate_ids_are_refused() {
    let mut e = setup();
    let issuer = e.issuer.insecure_clone();
    let mut t = terms(&e, 5);
    t.deadline = t.end; // deadline must be after the window
    expect_err(tx!(e, create_ix(&e, &t), &issuer), pod::error::BAD_TERMS);
    let t = terms(&e, 6);
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    e.svm.expire_blockhash();
    assert!(tx!(e, create_ix(&e, &t), &issuer).is_err(), "same id twice");
}

#[test]
fn faucet_mints_test_usdc_to_anyone() {
    let mut e = setup();
    let (mint, _) = Addr::find_program_address(&[pod::SEED_TEST_MINT], &e.program);
    let (authority, _) = Addr::find_program_address(&[pod::SEED_MINT_AUTHORITY], &e.program);
    let payer = e.provider.insecure_clone();
    let init = Instruction::new_with_bytes(
        e.program,
        &[pod::IX_INIT_FAUCET],
        vec![AccountMeta::new(payer.pubkey(), true), AccountMeta::new(mint, false), AccountMeta::new_readonly(SYSTEM, false), AccountMeta::new_readonly(TOKEN, false)],
    );
    send(&mut e.svm, &[init], &payer, &[]).unwrap();
    let user = Keypair::new();
    e.svm.airdrop(&user.pubkey(), 1_000_000_000).unwrap();
    let ta = Keypair::new();
    token_account(&mut e.svm, &user, &ta, &mint, &user.pubkey());
    let drip = Instruction::new_with_bytes(
        e.program,
        &[pod::IX_FAUCET],
        vec![
            AccountMeta::new_readonly(user.pubkey(), true),
            AccountMeta::new(mint, false),
            AccountMeta::new(ta.pubkey(), false),
            AccountMeta::new_readonly(authority, false),
            AccountMeta::new_readonly(TOKEN, false),
        ],
    );
    send(&mut e.svm, &[drip], &user, &[]).unwrap();
    assert_eq!(balance(&e.svm, &ta.pubkey()), pod::FAUCET_AMOUNT);
}

#[test]
fn version_reports_the_devnet_build() {
    let mut e = setup();
    let payer = e.issuer.insecure_clone();
    let ix = version_ix(&e);
    let l = logs(&mut e.svm, ix, &payer).unwrap();
    assert!(l.iter().any(|x| x.contains("cluster=devnet")), "{l:?}");
}

#[test]
fn unsafe_terms_are_refused() {
    let mut e = setup();
    let issuer = e.issuer.insecure_clone();
    let zero = Addr::default();
    // zero provider: a PASS could never be paid
    let t = terms(&e, 10);
    expect_err(tx!(e, create_ix_parties(&e, &t, &zero, &e.evaluator.pubkey()), &issuer), pod::error::BAD_TERMS);
    // zero evaluator: nobody could ever settle
    expect_err(tx!(e, create_ix_parties(&e, &t, &e.provider.pubkey(), &zero), &issuer), pod::error::BAD_TERMS);
    // settlement period shorter than an hour: the provider could be refunded out of a PASS by a tight deadline
    let mut t = terms(&e, 11);
    t.deadline = t.end + pod::MIN_SETTLE_PERIOD_SECS - 1;
    expect_err(tx!(e, create_ix(&e, &t), &issuer), pod::error::BAD_TERMS);
    // millisecond timestamps would lock the fee for millennia
    let t0 = now(&e.svm) * 1000;
    let t = Terms { id: 12, amount: 1, start: t0, end: t0 + 3_600_000, deadline: t0 + 7_200_000 };
    expect_err(tx!(e, create_ix(&e, &t), &issuer), pod::error::BAD_TERMS);
    // amount 0 and a window that already ended
    let mut t = terms(&e, 13);
    t.amount = 0;
    expect_err(tx!(e, create_ix(&e, &t), &issuer), pod::error::BAD_TERMS);
    let t0 = now(&e.svm);
    let t = Terms { id: 14, amount: 1, start: t0 - 7200, end: t0 - 3600, deadline: t0 + 3600 };
    expect_err(tx!(e, create_ix(&e, &t), &issuer), pod::error::BAD_TERMS);
    // the boundaries themselves are accepted
    let mut t = terms(&e, 15);
    t.deadline = t.end + pod::MIN_SETTLE_PERIOD_SECS;
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
}

#[test]
fn settlement_needs_evidence_and_the_right_accounts() {
    let mut e = setup();
    let issuer = e.issuer.insecure_clone();
    let t = terms(&e, 20);
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    warp_to(&mut e.svm, t.end + 1);
    let ev = e.evaluator.insecure_clone();
    let provider_ta = e.provider_ta.pubkey();

    // the all-zero evidence hash is reserved for expiry
    expect_err(tx!(e, settle_ix_hash(&e, 20, &ev.pubkey(), pod::OUTCOME_PASS, &provider_ta, [0; 32]), &ev), pod::error::EMPTY_EVIDENCE);
    // unknown outcome codes
    for bad in [0u8, pod::OUTCOME_EXPIRED, 9] {
        expect_err(tx!(e, settle_ix(&e, 20, &ev.pubkey(), bad, &provider_ta), &ev), pod::error::BAD_OUTCOME);
    }
    // a provider-owned account of another mint
    let other_mint = Keypair::new();
    let mut d = vec![20u8, 6];
    d.extend_from_slice(issuer.pubkey().as_ref());
    d.push(0);
    let init = Instruction::new_with_bytes(TOKEN, &d, vec![AccountMeta::new(other_mint.pubkey(), false)]);
    let ixs = [create_account_ix(&e.svm, &issuer.pubkey(), &other_mint.pubkey(), 82, &TOKEN), init];
    send(&mut e.svm, &ixs, &issuer, &[&other_mint]).unwrap();
    let wrong_ta = Keypair::new();
    let provider = e.provider.insecure_clone();
    token_account(&mut e.svm, &provider, &wrong_ta, &other_mint.pubkey(), &provider.pubkey());
    expect_err(tx!(e, settle_ix(&e, 20, &ev.pubkey(), pod::OUTCOME_PASS, &wrong_ta.pubkey()), &ev), pod::error::WRONG_TOKEN_ACCOUNT);

    // vault rent must go back to the issuer, not to the caller
    let mut ix = settle_ix(&e, 20, &ev.pubkey(), pod::OUTCOME_PASS, &provider_ta);
    ix.accounts[5] = AccountMeta::new(ev.pubkey(), false);
    expect_err(send(&mut e.svm, &[ix], &ev, &[]), pod::error::WRONG_OWNER);
    // a substituted vault
    e.svm.expire_blockhash();
    let mut ix = settle_ix(&e, 20, &ev.pubkey(), pod::OUTCOME_PASS, &provider_ta);
    ix.accounts[2] = AccountMeta::new(e.issuer_ta.pubkey(), false);
    expect_err(send(&mut e.svm, &[ix], &ev, &[]), pod::error::WRONG_VAULT);
    // an account that is not one of this program's agreements
    e.svm.expire_blockhash();
    let mut ix = settle_ix(&e, 20, &ev.pubkey(), pod::OUTCOME_PASS, &provider_ta);
    ix.accounts[1] = AccountMeta::new(e.issuer.pubkey(), false);
    expect_err(send(&mut e.svm, &[ix], &ev, &[]), pod::error::WRONG_OWNER);
    // the evaluator must sign
    e.svm.expire_blockhash();
    let mut ix = settle_ix(&e, 20, &ev.pubkey(), pod::OUTCOME_PASS, &provider_ta);
    ix.accounts[0] = AccountMeta::new_readonly(ev.pubkey(), false);
    expect_err(send(&mut e.svm, &[ix], &issuer, &[]), pod::error::NOT_SIGNER);

    // still settles correctly afterwards, and the vault rent is refunded to the issuer
    let issuer_lamports = e.svm.get_account(&issuer.pubkey()).unwrap().lamports;
    let vault_lamports = e.svm.get_account(&pdas(&e, 20).1).unwrap().lamports;
    e.svm.expire_blockhash();
    tx!(e, settle_ix(&e, 20, &ev.pubkey(), pod::OUTCOME_PASS, &provider_ta), &ev).unwrap();
    assert_eq!(balance(&e.svm, &provider_ta), 250_000_000);
    assert_eq!(e.svm.get_account(&issuer.pubkey()).unwrap().lamports, issuer_lamports + vault_lamports);
    // and cannot be expired after settling
    warp_to(&mut e.svm, t.deadline + 1);
    let anyone = e.provider.insecure_clone();
    expect_err(tx!(e, expire_ix(&e, 20, &anyone.pubkey()), &anyone), pod::error::NOT_FUNDED);
}

#[test]
fn settle_and_expire_do_not_overlap_at_the_deadline() {
    let mut e = setup();
    let issuer = e.issuer.insecure_clone();
    let t = terms(&e, 30);
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    warp_to(&mut e.svm, t.deadline);
    let anyone = e.provider.insecure_clone();
    expect_err(tx!(e, expire_ix(&e, 30, &anyone.pubkey()), &anyone), pod::error::NOT_EXPIRED);
    let ev = e.evaluator.insecure_clone();
    tx!(e, settle_ix(&e, 30, &ev.pubkey(), pod::OUTCOME_FAIL, &e.provider_ta.pubkey()), &ev).unwrap();
    assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 1_000_000_000);
}
