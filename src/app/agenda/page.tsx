{slots.map((s) => (
                        <div
                          key={s.m}
                          style={{
                            position: 'absolute',
                            top: s.m * pxPerMin + 'px',
                            left: 0,
                            right: 0,
                            borderTop: s.isHour
                              ? '1px solid #cbd5e1'
                              : '1px dotted #e2e8f0',
                            display: 'flex',
                            alignItems: 'center',
                          }}
                        >
                          <span
                            style={{
                              width: '54px',
                              paddingLeft: '5px',
                              fontSize: '10px',
                              color: s.isHour ? '#334155' : '#94a3b8',
                              fontWeight: s.isHour ? 600 : 400,
                              transform: s.m === 0 ? 'translateY(3px)' : 'translateY(1px)',
                              backgroundColor: s.m === 0 ? '#dbe6f0' : 'transparent',
                            }}
                          >
                            {s.showLabel ? s.lbl : ''}
                          </span>
                        </div>
                      ))}
