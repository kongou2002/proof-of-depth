//! LiteSVM tests for the mainnet build (`cargo build-sbf --features mainnet`, target/deploy-mainnet): the test-USDC
//! faucet is not in the binary, only Circle USDC can be escrowed, and the escrow flow is unchanged.

#[macro_use]
mod common;
use common::*;

fn setup_usdc() -> Env {
    setup_with(MAINNET_SO, Some(USDC))
}

#[test]
fn version_reports_the_mainnet_build() {
    let mut e = setup_usdc();
    let payer = e.issuer.insecure_clone();
    let ix = version_ix(&e);
    let l = logs(&mut e.svm, ix, &payer).unwrap();
    assert!(l.iter().any(|x| x.contains("cluster=mainnet-beta")), "{l:?}");
}

#[test]
fn faucet_instructions_do_not_exist() {
    let mut e = setup_usdc();
    let (mint, _) = Addr::find_program_address(&[pod::SEED_TEST_MINT], &e.program);
    let (authority, _) = Addr::find_program_address(&[pod::SEED_MINT_AUTHORITY], &e.program);
    let payer = e.provider.insecure_clone();
    let init = Instruction::new_with_bytes(
        e.program,
        &[pod::IX_INIT_FAUCET],
        vec![AccountMeta::new(payer.pubkey(), true), AccountMeta::new(mint, false), AccountMeta::new_readonly(SYSTEM, false), AccountMeta::new_readonly(TOKEN, false)],
    );
    let err = send(&mut e.svm, &[init], &payer, &[]).unwrap_err();
    assert!(err.contains("InvalidInstructionData"), "{err}");
    let drip = Instruction::new_with_bytes(
        e.program,
        &[pod::IX_FAUCET],
        vec![
            AccountMeta::new_readonly(payer.pubkey(), true),
            AccountMeta::new(mint, false),
            AccountMeta::new(e.provider_ta.pubkey(), false),
            AccountMeta::new_readonly(authority, false),
            AccountMeta::new_readonly(TOKEN, false),
        ],
    );
    let err = send(&mut e.svm, &[drip], &payer, &[]).unwrap_err();
    assert!(err.contains("InvalidInstructionData"), "{err}");
    assert!(e.svm.get_account(&mint).map(|a| a.lamports == 0).unwrap_or(true), "no test mint was created");
}

#[test]
fn only_usdc_can_be_escrowed() {
    // a fresh 6-decimal mint that is not USDC
    let mut e = setup_with(MAINNET_SO, None);
    let issuer = e.issuer.insecure_clone();
    let t = terms(&e, 1);
    expect_err(tx!(e, create_ix(&e, &t), &issuer), pod::error::WRONG_MINT);
    assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 1_000_000_000);
}

#[test]
fn usdc_pass_pays_the_provider_once() {
    let mut e = setup_usdc();
    let issuer = e.issuer.insecure_clone();
    let t = terms(&e, 1);
    tx!(e, create_ix(&e, &t), &issuer).unwrap();
    assert_eq!(balance(&e.svm, &pdas(&e, 1).1), 250_000_000);
    let ev = e.evaluator.insecure_clone();
    expect_err(tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &ev), pod::error::WINDOW_OPEN);
    warp_to(&mut e.svm, t.end + 60);
    tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_PASS, &e.provider_ta.pubkey()), &ev).unwrap();
    assert_eq!(balance(&e.svm, &e.provider_ta.pubkey()), 250_000_000);
    assert_eq!(agreement_byte(&e, 1, pod::agreement::STATE), pod::STATE_RELEASED);
    e.svm.expire_blockhash();
    expect_err(tx!(e, settle_ix(&e, 1, &ev.pubkey(), pod::OUTCOME_FAIL, &e.provider_ta.pubkey()), &ev), pod::error::NOT_FUNDED);
}

#[test]
fn usdc_fail_refunds_and_unsettled_expires() {
    let mut e = setup_usdc();
    let issuer = e.issuer.insecure_clone();
    let t2 = terms(&e, 2);
    tx!(e, create_ix(&e, &t2), &issuer).unwrap();
    let t3 = terms(&e, 3);
    tx!(e, create_ix(&e, &t3), &issuer).unwrap();
    assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 500_000_000);
    warp_to(&mut e.svm, t2.end + 1);
    let ev = e.evaluator.insecure_clone();
    tx!(e, settle_ix(&e, 2, &ev.pubkey(), pod::OUTCOME_FAIL, &e.provider_ta.pubkey()), &ev).unwrap();
    warp_to(&mut e.svm, t3.deadline + 1);
    let anyone = e.provider.insecure_clone();
    tx!(e, expire_ix(&e, 3, &anyone.pubkey()), &anyone).unwrap();
    assert_eq!(balance(&e.svm, &e.issuer_ta.pubkey()), 1_000_000_000);
    assert_eq!(balance(&e.svm, &e.provider_ta.pubkey()), 0);
    assert_eq!(agreement_byte(&e, 3, pod::agreement::OUTCOME), pod::OUTCOME_EXPIRED);
}
