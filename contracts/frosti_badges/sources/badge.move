/// Achievement badges for Frosti players.
/// The game server signs an approval once a player has earned a badge. Only the approved wallet
/// can use it, once per badge, and a badge can never be sold or sent on.
module frosti_badges::badge;

use std::bcs;
use std::internal;
use std::string::String;
use sui::clock::Clock;
use sui::display_registry::{Self, DisplayRegistry};
use sui::ed25519;
use sui::event;
use sui::table::{Self, Table};

const ENotApproved: u64 = 1;
const EExpired: u64 = 2;
const EAlreadyMinted: u64 = 3;
const EBadKey: u64 = 4;

/// Keeps a badge approval from being mistaken for any other signed message.
const DOMAIN: vector<u8> = b"frosti-badge-v1";

/// No `store`, so it stays with the player who earned it.
public struct Badge has key {
    id: UID,
    kind: String,
    name: String,
    description: String,
    image_url: String,
    player: address,
    /// 1 for the first badge ever minted, and so on.
    number: u64,
    minted_at_ms: u64,
}

/// Knows the server's public key and who already has which badge.
public struct Office has key {
    id: UID,
    signer_key: vector<u8>,
    minted: Table<Claim, u64>,
    total: u64,
}

public struct AdminCap has key, store { id: UID }

public struct Claim has copy, drop, store { player: address, kind: String }

/// Exactly what the server signs.
public struct Approval has drop {
    domain: vector<u8>,
    office: address,
    player: address,
    kind: String,
    name: String,
    description: String,
    image_url: String,
    expires_ms: u64,
}

public struct BadgeMinted has copy, drop {
    badge_id: address,
    player: address,
    kind: String,
    number: u64,
}

fun init(ctx: &mut TxContext) {
    transfer::transfer(AdminCap { id: object::new(ctx) }, ctx.sender());
    transfer::share_object(Office {
        id: object::new(ctx),
        signer_key: vector[],
        minted: table::new(ctx),
        total: 0,
    });
}

/// Run once after publishing: tells wallets how to show a badge, then opens minting.
#[allow(lint(self_transfer))]
public fun open(
    admin: &AdminCap,
    office: &mut Office,
    key: vector<u8>,
    registry: &mut DisplayRegistry,
    ctx: &mut TxContext,
) {
    let (mut show, cap) = display_registry::new<Badge>(registry, internal::permit(), ctx);
    show.set(&cap, b"name".to_string(), b"{name}".to_string());
    show.set(&cap, b"description".to_string(), b"{description}".to_string());
    show.set(&cap, b"image_url".to_string(), b"{image_url}".to_string());
    show.set(&cap, b"project_url".to_string(), b"https://web3-frosti.vercel.app".to_string());
    show.set(&cap, b"creator".to_string(), b"Frosti".to_string());
    show.share();
    transfer::public_transfer(cap, ctx.sender());
    set_signer(admin, office, key);
}

/// Changes the server key. Minting stays closed until one is set.
public fun set_signer(_: &AdminCap, office: &mut Office, key: vector<u8>) {
    assert!(key.length() == 32, EBadKey);
    office.signer_key = key;
}

#[allow(lint(self_transfer))]
public fun mint(
    office: &mut Office,
    kind: String,
    name: String,
    description: String,
    image_url: String,
    expires_ms: u64,
    signature: vector<u8>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let player = ctx.sender();
    let now = clock.timestamp_ms();
    assert!(now < expires_ms, EExpired);
    let approval = Approval {
        domain: DOMAIN,
        office: object::uid_to_address(&office.id),
        player,
        kind,
        name,
        description,
        image_url,
        expires_ms,
    };
    assert!(
        office.signer_key.length() == 32
            && ed25519::ed25519_verify(&signature, &office.signer_key, &bcs::to_bytes(&approval)),
        ENotApproved,
    );
    let claim = Claim { player, kind };
    assert!(!office.minted.contains(claim), EAlreadyMinted);
    office.total = office.total + 1;
    office.minted.add(claim, office.total);

    let badge = Badge {
        id: object::new(ctx),
        kind,
        name,
        description,
        image_url,
        player,
        number: office.total,
        minted_at_ms: now,
    };
    event::emit(BadgeMinted {
        badge_id: object::uid_to_address(&badge.id),
        player,
        kind,
        number: badge.number,
    });
    transfer::transfer(badge, player);
}

public fun total(office: &Office): u64 { office.total }

public fun has_badge(office: &Office, player: address, kind: String): bool {
    office.minted.contains(Claim { player, kind })
}
