// Parse the canonical Blood header block without keeping VM handles in C.
// The HTTP parser caps fields at 128 and adds its own framing and route.
static int request_fields(char *at,struct request *r,struct vessel_field *fields) {
    int count=0;
    while (*at) {
        char *stop=strstr(at,"\r\n");
        if (!stop) return -1;
        *stop=0;
        char *colon=strchr(at,':');
        if (!colon) return -1;
        *colon++=0;
        colon+=strspn(colon," \t");
        if (!strcasecmp(at,"x-bless-route")) {
            snprintf(r->route,sizeof r->route,"%s",colon);
        } else if (!strcasecmp(at,"connection")) r->close=true;
        else if (!strcasecmp(at,"x-bless-gzip")) r->gzip=true;
        else if (!strcasecmp(at,"x-bless-legacy")) r->legacy=true;
        else {
            if (count>=VESSEL_MAX_FIELDS) return -1;
            fields[count++]=(struct vessel_field){at,colon};
        }
        at=stop+2;
    }
    return count;
}
