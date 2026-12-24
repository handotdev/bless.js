// This single-threaded probe drives both sides against the same socket
// pair. Verify the exact byte boundary, not just the write counters.
static void backlog(void) {
    assert(offer(201)==0);
    assert(offer(202)==0);
    receive_command(SUBMIT,201);
    assert(queued_work);
    respond(201,DONE,"busy");
    check_empty();
    pick(201,DONE,4);
    assert(vessel_write_reply(peer[0])==4);
    bless_release();
    check_bytes("busy");
    receive_command(SUBMIT,202);
    assert(!queued_work);
    respond(202,DONE,"idle");
    check_bytes("idle");
    pick(202,DONE,0);
    assert(vessel_write_reply(peer[0])==0);
    bless_release();
    check_empty();
}
